const jwt = require("jsonwebtoken");
const {
  sanitizeObject,
  securityHeaders,
  createCsrfOriginGuard,
  isSafeImageUrl,
  isValidImageBase64,
  extractSocketClientIp,
  safeSocketHandler,
  createSocketRateLimiter,
  isValidObjectId,
} = require("../../middleware/security");
const {
  SESSION_COOKIE_NAME,
  parseCookies,
  getSessionCookieOptions,
  signSessionToken,
  extractRequestToken,
  extractSocketToken,
} = require("../../utils/authCookie");
const { publicAvatarUrl } = require("../../utils/avatar");
const balloon = require("../../games/balloon");
const road = require("../../games/road");

describe("security middleware & validators", () => {
  test("sanitizeObject strips NoSQL $ operators, dot-notation keys, and prototype-pollution keys recursively", () => {
    const payload = JSON.parse(
      '{"email":{"$ne":""},"a.b":"evil","nested":{"$gt":0,"ok":"yes","__proto__":{"isAdmin":true}},"constructor":{"bad":1},"arr":[{"$where":"1==1","x.y":2,"safe":42}]}'
    );
    sanitizeObject(payload);
    expect(payload.email).toEqual({});
    expect(payload["a.b"]).toBeUndefined();
    expect(payload.nested).toEqual({ ok: "yes" });
    expect(Object.prototype.hasOwnProperty.call(payload, "constructor")).toBe(false);
    expect(payload.arr[0]).toEqual({ safe: 42 });
    expect(({}).isAdmin).toBeUndefined();
  });

  test("securityHeaders sets defensive headers including enforced CSP, COOP, CORP, and HSTS only on trusted HTTPS", () => {
    const headers = {};
    const res = { setHeader: (k, v) => (headers[k] = v) };
    let nextCalled = false;
    securityHeaders({ secure: true, headers: {}, socket: { remoteAddress: "127.0.0.1" } }, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(true);
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Cross-Origin-Opener-Policy"]).toBe("same-origin-allow-popups");
    expect(headers["Cross-Origin-Resource-Policy"]).toBe("same-site");
    expect(headers["Content-Security-Policy"]).toContain("object-src 'none'");
    expect(headers["Content-Security-Policy-Report-Only"]).toBeUndefined();
    expect(headers["Strict-Transport-Security"]).toContain("max-age=31536000");

    // In production, CSP also adds upgrade-insecure-requests
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const prodHeaders = {};
    securityHeaders(
      { secure: true, headers: {}, socket: { remoteAddress: "127.0.0.1" } },
      { setHeader: (k, v) => (prodHeaders[k] = v) },
      () => {}
    );
    expect(prodHeaders["Content-Security-Policy"]).toContain("upgrade-insecure-requests");

    // Spoofed x-forwarded-proto from untrusted direct remote peer must NOT trigger HSTS in dev
    process.env.NODE_ENV = "development";
    const spoofedHeaders = {};
    securityHeaders(
      { secure: false, headers: { "x-forwarded-proto": "https" }, socket: { remoteAddress: "203.0.113.5" } },
      { setHeader: (k, v) => (spoofedHeaders[k] = v) },
      () => {}
    );
    process.env.NODE_ENV = prevEnv;
    expect(spoofedHeaders["Strict-Transport-Security"]).toBeUndefined();
  });

  test("isSafeImageUrl permits local /images and public https:// while blocking javascript:, data:, http:// in prod, and private hosts", () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    expect(isSafeImageUrl("")).toBe(true);
    expect(isSafeImageUrl("/images/cases/gladiator.webp")).toBe(true);
    expect(isSafeImageUrl("https://crixus.com.ar/images/og.jpg")).toBe(true);
    expect(isSafeImageUrl("http://crixus.com.ar/images/og.jpg")).toBe(false);
    expect(isSafeImageUrl("https://127.0.0.1/secret.png")).toBe(false);
    expect(isSafeImageUrl("https://localhost/secret.png")).toBe(false);
    expect(isSafeImageUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafeImageUrl("https://192.168.1.1/admin.png")).toBe(false);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeImageUrl("//evil.com/x.png")).toBe(false);
    process.env.NODE_ENV = prevEnv;
  });

  test("isValidImageBase64 checks magic bytes for PNG and JPEG and enforces 300KB cap", () => {
    const pngB64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).toString("base64");
    const jpgB64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]).toString("base64");
    const fakeHtmlB64 = Buffer.from("<script>alert(1)</script>").toString("base64");

    expect(isValidImageBase64(`data:image/png;base64,${pngB64}`)).toBe(true);
    expect(isValidImageBase64(`data:image/jpeg;base64,${jpgB64}`)).toBe(true);
    expect(isValidImageBase64(`data:image/png;base64,${fakeHtmlB64}`)).toBe(false);
    expect(isValidImageBase64("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=")).toBe(false);
    expect(isValidImageBase64(`data:image/png;base64,${pngB64}${"A".repeat(310 * 1024)}`)).toBe(false);
  });

  test("extractSocketClientIp blocks X-Forwarded-For spoofing and trusts only loopback proxy", () => {
    // Direct external client spoofing X-Forwarded-For must be ignored
    const spoofedDirect = {
      handshake: { address: "198.51.100.7", headers: { "x-forwarded-for": "1.2.3.4" } },
    };
    expect(extractSocketClientIp(spoofedDirect)).toBe("198.51.100.7");

    // Behind local Nginx proxy: client prepended fake IP, Nginx appended real IP at the end
    const behindNginx = {
      handshake: {
        address: "::ffff:127.0.0.1",
        headers: { "x-forwarded-for": "9.9.9.9, 203.0.113.42" },
      },
    };
    expect(extractSocketClientIp(behindNginx)).toBe("203.0.113.42");

    // Behind local Nginx proxy with X-Real-IP preferred
    const behindNginxReal = {
      handshake: {
        address: "127.0.0.1",
        headers: { "x-real-ip": "203.0.113.99", "x-forwarded-for": "9.9.9.9, 203.0.113.99" },
      },
    };
    expect(extractSocketClientIp(behindNginxReal)).toBe("203.0.113.99");
  });

  test("safeSocketHandler catches sync throws and async rejections without crashing", async () => {
    const ack = jest.fn();
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    const syncWrapped = safeSocketHandler("test:sync", (payload) => {
      return payload.missingProp.boom;
    });
    expect(() => syncWrapped(null, ack)).not.toThrow();
    expect(ack).toHaveBeenCalledWith({ ok: false, message: "Internal error" });

    const ack2 = jest.fn();
    const asyncWrapped = safeSocketHandler("test:async", async (payload) => {
      return payload.missingProp.boom;
    });
    expect(() => asyncWrapped(null, ack2)).not.toThrow();
    await new Promise((r) => setImmediate(r));
    expect(ack2).toHaveBeenCalledWith({ ok: false, message: "Internal error" });

    errSpy.mockRestore();
  });

  test("createCsrfOriginGuard blocks cross-origin cookie-authenticated mutations", () => {
    const guard = createCsrfOriginGuard({ allowedOrigins: ["https://crixus.com.ar"], isDevelopment: false });
    const status = jest.fn(() => ({ json: jest.fn() }));
    const next = jest.fn();

    guard(
      {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=abc`, origin: "https://evil.example" },
      },
      { status },
      next
    );
    expect(status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();

    guard(
      {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=abc`, origin: "https://crixus.com.ar", "sec-fetch-site": "same-origin" },
      },
      { status },
      next
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  test("publicAvatarUrl converts inline base64 data URIs into lightweight cacheable avatar paths", () => {
    const url = publicAvatarUrl("507f1f77bcf86cd799439011", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==");
    expect(url).toMatch(/^\/users\/507f1f77bcf86cd799439011\/avatar\?v=[a-f0-9]{10}$/);
    expect(publicAvatarUrl("507f1f77bcf86cd799439011", "/images/logo-crixus-v2.webp")).toBe("/images/logo-crixus-v2.webp");
  });

  test("balloon and road reject Object.prototype property names as invalid mode/difficulty", async () => {
    const bRes = await balloon.start("507f1f77bcf86cd799439011", 10, "toString", null);
    expect(bRes.status).toBe(400);
    const rRes = await road.start("507f1f77bcf86cd799439011", 10, "constructor", null);
    expect(rRes.status).toBe(400);
  });

  test("createSocketRateLimiter throttles rapid event bursts and resets after window", () => {
    const limit = createSocketRateLimiter({ maxEvents: 3, windowMs: 1000 });
    expect(limit(100)).toBe(false);
    expect(limit(200)).toBe(false);
    expect(limit(300)).toBe(false);
    expect(limit(400)).toBe(true);
    expect(limit(1200)).toBe(false);
  });

  test("isValidObjectId validates MongoDB ObjectIds strictly", () => {
    expect(isValidObjectId("507f1f77bcf86cd799439011")).toBe(true);
    expect(isValidObjectId("not-an-id")).toBe(false);
    expect(isValidObjectId(null)).toBe(false);
  });

  test("parseCookies parses cookie header safely and ignores prototype keys", () => {
    const parsed = parseCookies(
      `foo=bar; ${SESSION_COOKIE_NAME}=tok%2E123; __proto__=evil; constructor=bad`
    );
    expect(parsed.foo).toBe("bar");
    expect(parsed[SESSION_COOKIE_NAME]).toBe("tok.123");
    expect(Object.prototype.hasOwnProperty.call(parsed, "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsed, "constructor")).toBe(false);
  });

  test("getSessionCookieOptions trusts req.secure / loopback proxy and ignores spoofed x-forwarded-proto", () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";

    const httpsLoopback = getSessionCookieOptions({
      secure: false,
      socket: { remoteAddress: "127.0.0.1" },
      headers: { "x-forwarded-proto": "https" },
    });
    expect(httpsLoopback.httpOnly).toBe(true);
    expect(httpsLoopback.sameSite).toBe("lax");
    expect(httpsLoopback.secure).toBe(true);

    const spoofedExternal = getSessionCookieOptions({
      secure: false,
      socket: { remoteAddress: "198.51.100.1" },
      headers: { "x-forwarded-proto": "https" },
    });
    expect(spoofedExternal.secure).toBe(false);

    const directHttps = getSessionCookieOptions({ secure: true, headers: {} });
    expect(directHttps.secure).toBe(true);

    process.env.NODE_ENV = prevEnv;
  });

  test("signSessionToken issues short-lived TTL for admin accounts", () => {
    const prevSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "unit-test-secret-key-at-least-32-chars";
    const adminTok = signSessionToken({ _id: "507f1f77bcf86cd799439011", isAdmin: true, tokenVersion: 2 }, { bearer: true });
    const playerTok = signSessionToken({ _id: "507f1f77bcf86cd799439011", isAdmin: false, tokenVersion: 0 });
    const adminDec = jwt.verify(adminTok, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    const playerDec = jwt.verify(playerTok, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    expect(adminDec.exp - adminDec.iat).toBe(2 * 60 * 60);
    expect(playerDec.exp - playerDec.iat).toBe(30 * 24 * 60 * 60);
    process.env.JWT_SECRET = prevSecret;
  });

  test("extractRequestToken & extractSocketToken prefer HttpOnly cookie over Bearer/auth", () => {
    const reqBoth = {
      headers: { cookie: `${SESSION_COOKIE_NAME}=from-cookie` },
      header: () => "Bearer from-header",
    };
    expect(extractRequestToken(reqBoth)).toEqual({ token: "from-cookie", source: "cookie" });

    const reqBearer = { headers: {}, header: () => "Bearer from-header" };
    expect(extractRequestToken(reqBearer)).toEqual({ token: "from-header", source: "bearer" });

    const sockBoth = {
      handshake: {
        headers: { cookie: `${SESSION_COOKIE_NAME}=sock-cookie` },
        auth: { token: "sock-auth" },
      },
    };
    expect(extractSocketToken(sockBoth)).toBe("sock-cookie");
    expect(extractSocketToken({ handshake: { headers: {}, auth: { token: "sock-auth" } } })).toBe(
      "sock-auth"
    );
  });
});
