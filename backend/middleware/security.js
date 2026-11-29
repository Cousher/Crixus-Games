const mongoose = require("mongoose");

const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const LOOPBACK_IPS = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/**
 * Returns true if an IP address belongs to the local loopback interface
 * (e.g., Nginx reverse proxy running on the same host).
 */
function isLoopbackAddress(addr) {
  if (typeof addr !== "string") return false;
  return LOOPBACK_IPS.has(addr.trim());
}

/**
 * Recursively strips prototype-pollution keys, MongoDB operator keys
 * (starting with `$`), and MongoDB dot-notation path keys (containing `.`)
 * from untrusted request payloads (body, query, params).
 */
function sanitizeObject(value, depth = 0) {
  if (depth > 12 || value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      value[i] = sanitizeObject(value[i], depth + 1);
    }
    return value;
  }
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key) || key.startsWith("$") || key.includes(".")) {
      delete value[key];
      continue;
    }
    value[key] = sanitizeObject(value[key], depth + 1);
  }
  return value;
}

const sanitizePayload = (req, _res, next) => {
  if (req.body && typeof req.body === "object") sanitizeObject(req.body);
  if (req.query && typeof req.query === "object") sanitizeObject(req.query);
  if (req.params && typeof req.params === "object") sanitizeObject(req.params);
  next();
};

/**
 * Enforced Content-Security-Policy tailored to Crixus Games (React SPA +
 * Socket.IO + Google Sign-In + Google Fonts + Google Tag / AdSense).
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' https://www.googletagmanager.com https://pagead2.googlesyndication.com https://accounts.google.com https://ep2.adtrafficquality.google https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://partner.googleadservices.com https://adservice.google.com https://fundingchoicesmessages.google.com https://www.google.com https://www.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' wss: ws: https://accounts.google.com https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://stats.g.doubleclick.net https://pagead2.googlesyndication.com https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google https://googleads.g.doubleclick.net https://fundingchoicesmessages.google.com https://csi.gstatic.com",
  "frame-src 'self' https://accounts.google.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://www.google.com https://ep2.adtrafficquality.google https://fundingchoicesmessages.google.com",
  "worker-src 'self' blob:",
  "media-src 'self' blob: data:",
].join("; ");

/**
 * Standard defensive HTTP security headers (Helmet-equivalent without extra dep).
 * Trusts `req.secure` (governed by Express `trust proxy: "loopback"`) rather than
 * accepting spoofed `x-forwarded-proto` headers from direct untrusted callers.
 */
const securityHeaders = (req, res, next) => {
  const isProd = process.env.NODE_ENV === "production";
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader(
    "Content-Security-Policy",
    isProd ? `${CONTENT_SECURITY_POLICY}; upgrade-insecure-requests` : CONTENT_SECURITY_POLICY
  );

  const remoteAddr = req && req.socket && req.socket.remoteAddress;
  const forwardedProto =
    isLoopbackAddress(remoteAddr) &&
    req &&
    req.headers &&
    typeof req.headers["x-forwarded-proto"] === "string"
      ? req.headers["x-forwarded-proto"].split(",")[0].trim().toLowerCase()
      : "";

  if ((req && req.secure) || forwardedProto === "https" || isProd) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
};

/**
 * Defense-in-depth CSRF guard for state-changing HTTP requests carrying the
 * session cookie: when the browser sends an `Origin` or `Sec-Fetch-Site` header,
 * verifies it matches the allowed origin list (or same-origin/same-site).
 */
function createCsrfOriginGuard({ allowedOrigins = [], isDevelopment = false } = {}) {
  const allowedSet = new Set(allowedOrigins);
  const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

  return (req, res, next) => {
    if (isDevelopment || !MUTATING_METHODS.has(req.method)) {
      return next();
    }
    const cookieHeader = req.headers && req.headers.cookie;
    if (typeof cookieHeader !== "string" || !cookieHeader.includes("crixus_session=")) {
      return next();
    }

    const origin = req.headers.origin;
    if (typeof origin === "string" && origin.length > 0 && !allowedSet.has(origin)) {
      return res.status(403).json({ message: "Cross-site request blocked" });
    }

    const fetchSite =
      typeof req.headers["sec-fetch-site"] === "string"
        ? req.headers["sec-fetch-site"].toLowerCase()
        : "";
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site" && fetchSite !== "none") {
      return res.status(403).json({ message: "Cross-site request blocked" });
    }

    return next();
  };
}

/**
 * Checks if a hostname points to loopback or private/link-local RFC1918 ranges
 * so admin-supplied image URLs cannot reference internal network hosts.
 */
function isPrivateOrLocalHostname(hostname) {
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (h === "localhost" || h === "::1" || h.endsWith(".localhost") || h.endsWith(".local")) {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^169\.254\./.test(h) || /^0\./.test(h)) {
    return true;
  }
  if (/^192\.168\./.test(h)) return true;
  const m172 = /^172\.(\d{1,3})\./.exec(h);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (/^(fc|fd|fe80):/i.test(h)) return true;
  return false;
}

/**
 * Validates that an image URL stored by admins or OAuth providers is either
 * empty, a relative `/images/...` path, or an `https://` public URL
 * (rejects `javascript:`, `data:`, `http://` in production, and private hosts).
 */
function isSafeImageUrl(url) {
  if (url === undefined || url === null || url === "") return true;
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (trimmed.length > 512) return false;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !/[\r\n]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    const allowHttp = process.env.NODE_ENV === "development";
    if (parsed.protocol !== "https:" && !(allowHttp && parsed.protocol === "http:")) {
      return false;
    }
    if (isPrivateOrLocalHostname(parsed.hostname)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates a base64 PNG/JPEG data URI including character validation, size cap
 * (300 KB — ample for resized avatars without enabling DB/memory bloat), and
 * file magic bytes (PNG: 89 50 4E 47, JPEG: FF D8 FF).
 */
const MAX_BASE64_IMAGE_LENGTH = 300 * 1024;
function isValidImageBase64(str) {
  if (typeof str !== "string" || str.length > MAX_BASE64_IMAGE_LENGTH) {
    return false;
  }
  const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/.exec(str);
  if (!match) return false;
  const [, mime, b64] = match;
  if (b64.length < 16) return false;
  try {
    const header = Buffer.from(b64.slice(0, 16), "base64");
    if (mime === "png") {
      return (
        header.length >= 4 &&
        header[0] === 0x89 &&
        header[1] === 0x50 &&
        header[2] === 0x4e &&
        header[3] === 0x47
      );
    }
    return (
      header.length >= 3 &&
      header[0] === 0xff &&
      header[1] === 0xd8 &&
      header[2] === 0xff
    );
  } catch {
    return false;
  }
}

/**
 * Resolves the real client IP for a Socket.IO handshake without trusting
 * client-spoofable `X-Forwarded-For` entries:
 * - Only consults proxy headers when the direct TCP peer is loopback (Nginx).
 * - Prefers `X-Real-IP` (set by Nginx to `$remote_addr`), falling back to the
 *   RIGHTMOST entry of `X-Forwarded-For` (appended by the trusted proxy).
 */
function extractSocketClientIp(socket) {
  const remoteAddr =
    (socket && socket.conn && socket.conn.remoteAddress) ||
    (socket && socket.handshake && socket.handshake.address) ||
    "";
  const headers = (socket && socket.handshake && socket.handshake.headers) || {};

  if (isLoopbackAddress(remoteAddr)) {
    const realIp = headers["x-real-ip"];
    if (typeof realIp === "string" && realIp.trim()) {
      return realIp.trim();
    }
    const forwarded = headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim()) {
      const parts = forwarded
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        return parts[parts.length - 1];
      }
    }
  }

  return remoteAddr || "unknown";
}

/**
 * Wraps a Socket.IO event handler (sync or async) so malformed payloads or
 * unexpected runtime errors can never trigger uncaught exceptions or unhandled
 * promise rejections that crash the Node.js process.
 */
function safeSocketHandler(eventName, handler) {
  return (...args) => {
    const maybeAck = args.length > 0 && typeof args[args.length - 1] === "function"
      ? args[args.length - 1]
      : null;

    const handleFailure = (err) => {
      console.error(`[socket:${eventName}] unhandled handler error:`, err && err.message ? err.message : err);
      if (maybeAck) {
        try {
          maybeAck({ ok: false, message: "Internal error" });
        } catch {
          // ignore ack write errors
        }
      }
    };

    try {
      const result = handler(...args);
      if (result && typeof result.then === "function") {
        result.catch(handleFailure);
      }
    } catch (err) {
      handleFailure(err);
    }
  };
}

/**
 * Sliding-window per-socket event rate limiter.
 */
function createSocketRateLimiter({ maxEvents = 15, windowMs = 5000 } = {}) {
  const timestamps = [];
  return function isRateLimited(now = Date.now()) {
    while (timestamps.length > 0 && now - timestamps[0] >= windowMs) {
      timestamps.shift();
    }
    if (timestamps.length >= maxEvents) {
      return true;
    }
    timestamps.push(now);
    return false;
  };
}

const isValidObjectId = (id) => typeof id === "string" && mongoose.isValidObjectId(id);

module.exports = {
  CONTENT_SECURITY_POLICY,
  MAX_BASE64_IMAGE_LENGTH,
  isLoopbackAddress,
  sanitizeObject,
  sanitizePayload,
  securityHeaders,
  createCsrfOriginGuard,
  isSafeImageUrl,
  isValidImageBase64,
  extractSocketClientIp,
  safeSocketHandler,
  createSocketRateLimiter,
  isValidObjectId,
};
