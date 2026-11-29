const jwt = require("jsonwebtoken");
const { isLoopbackAddress } = require("../middleware/security");

const SESSION_COOKIE_NAME = "crixus_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days for regular players
const ADMIN_SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours for admin cookies
const ADMIN_BEARER_TTL = "2h"; // 2 hours for standalone admin tool bearer tokens
const FORBIDDEN_COOKIE_KEYS = new Set(["__proto__", "prototype", "constructor"]);

/**
 * Safely parses an HTTP Cookie header into a null-prototype dictionary.
 */
function parseCookies(cookieHeader) {
  const cookies = Object.create(null);
  if (typeof cookieHeader !== "string" || cookieHeader.length === 0) {
    return cookies;
  }
  const pairs = cookieHeader.split(";");
  for (const rawPair of pairs) {
    const eqIndex = rawPair.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = rawPair.slice(0, eqIndex).trim();
    if (!key || FORBIDDEN_COOKIE_KEYS.has(key)) continue;
    const rawVal = rawPair.slice(eqIndex + 1).trim();
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

/**
 * Builds cookie options for the HttpOnly session cookie.
 * Uses `Secure` in production, when Express `req.secure` is true, or when a
 * trusted loopback reverse proxy forwards `X-Forwarded-Proto: https` (direct
 * untrusted callers cannot spoof `x-forwarded-proto`).
 */
function getSessionCookieOptions(req, { includeMaxAge = true, maxAgeMs = SESSION_TTL_MS } = {}) {
  const isProd = process.env.NODE_ENV === "production";
  const remoteAddr = req && req.socket && req.socket.remoteAddress;
  const forwardedProto =
    isLoopbackAddress(remoteAddr) &&
    req &&
    req.headers &&
    typeof req.headers["x-forwarded-proto"] === "string"
      ? req.headers["x-forwarded-proto"].split(",")[0].trim().toLowerCase()
      : "";
  const isSecure = isProd || Boolean(req && req.secure) || forwardedProto === "https";

  const opts = {
    httpOnly: true,
    secure: isSecure,
    sameSite: "lax",
    path: "/",
  };
  if (includeMaxAge) {
    opts.maxAge = maxAgeMs;
  }
  return opts;
}

/**
 * Signs a session JWT bound to both userId and the user's current tokenVersion
 * so incrementing tokenVersion immediately revokes all existing sessions.
 * Admin accounts automatically receive shorter-lived tokens.
 */
function signSessionToken(user, { bearer = false } = {}) {
  const userId = (user._id || user.id).toString();
  const tv = typeof user.tokenVersion === "number" ? user.tokenVersion : 0;
  const isAdmin = Boolean(user.isAdmin);
  const expiresIn = isAdmin ? (bearer ? ADMIN_BEARER_TTL : "4h") : "30d";
  return jwt.sign({ userId, tv }, process.env.JWT_SECRET, {
    expiresIn,
    algorithm: "HS256",
  });
}

function setSessionCookie(res, req, token, { isAdmin = false } = {}) {
  const maxAgeMs = isAdmin ? ADMIN_SESSION_TTL_MS : SESSION_TTL_MS;
  res.cookie(
    SESSION_COOKIE_NAME,
    token,
    getSessionCookieOptions(req, { includeMaxAge: true, maxAgeMs })
  );
}

function clearSessionCookie(res, req) {
  res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req, { includeMaxAge: false }));
}

/**
 * Extracts a JWT from an Express request: prefers the HttpOnly session cookie,
 * falling back to `Authorization: Bearer <token>` for standalone admin tools
 * and automated API tests.
 */
function extractRequestToken(req) {
  const cookies = parseCookies(req && req.headers && req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (typeof cookieToken === "string" && cookieToken.length > 0) {
    return { token: cookieToken, source: "cookie" };
  }

  const authHeader =
    req && typeof req.header === "function"
      ? req.header("Authorization")
      : req && req.headers && req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.length > 0) {
    const parts = authHeader.split(" ");
    if (parts.length === 2 && parts[0] === "Bearer" && parts[1]) {
      return { token: parts[1], source: "bearer" };
    }
    return { token: null, source: "invalid_bearer" };
  }

  return { token: null, source: null };
}

/**
 * Extracts a JWT from a Socket.io handshake: prefers the HttpOnly cookie sent
 * on the upgrade/polling request, falling back to `handshake.auth.token`.
 */
function extractSocketToken(socket) {
  const cookieHeader =
    socket && socket.handshake && socket.handshake.headers && socket.handshake.headers.cookie;
  const cookies = parseCookies(cookieHeader);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (typeof cookieToken === "string" && cookieToken.length > 0) {
    return cookieToken;
  }
  const authToken =
    socket && socket.handshake && socket.handshake.auth && socket.handshake.auth.token;
  if (typeof authToken === "string" && authToken.length > 0) {
    return authToken;
  }
  return null;
}

module.exports = {
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  ADMIN_SESSION_TTL_MS,
  ADMIN_BEARER_TTL,
  parseCookies,
  getSessionCookieOptions,
  signSessionToken,
  setSessionCookie,
  clearSessionCookie,
  extractRequestToken,
  extractSocketToken,
};
