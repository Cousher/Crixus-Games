const rateLimit = require("express-rate-limit");

// Rate limits for abuse-prone endpoints.
// NOTE: index.js sets `trust proxy` to loopback so req.ip is the real client
// IP when Nginx forwards the request (and can't be spoofed by direct callers).

// Login / register / google login: brute-force and account-farming protection (per IP)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many attempts, please try again later" },
});

// Faucets (bonus, streak, missions, level rewards): keyed per user so players
// behind the same NAT/Wi-Fi don't block each other. Must run AFTER isAuthenticated.
const rewardsLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => (req.user && req.user._id ? `u:${req.user._id}` : `ip:${req.ip}`),
  message: { message: "Too many requests, slow down" },
});

// General API rate limit per IP to protect against request flooding
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 800,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many requests, please try again later" },
});

// Game action rate limit per user/IP to prevent automated betting/opening scripts
const gamesLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 90,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => (req.user && req.user._id ? `u:${req.user._id}` : `ip:${req.ip}`),
  message: { message: "Too many game actions, please slow down" },
});

// Dedicated rate limit on outgoing friend requests (per authenticated user) to
// prevent notification spam and social graph harassment. Runs AFTER isAuthenticated.
const friendRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => (req.user && req.user._id ? `u:${req.user._id}` : `ip:${req.ip}`),
  message: { message: "Too many friend requests, please try again later" },
});

// Profile picture uploads (DB write + image decode protection). Runs AFTER isAuthenticated.
const profilePictureLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => (req.user && req.user._id ? `u:${req.user._id}` : `ip:${req.ip}`),
  message: { message: "Too many profile picture updates, please wait a few minutes" },
});

// Marketplace listing/buy/delete mutations. Runs AFTER isAuthenticated.
const marketplaceWriteLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => (req.user && req.user._id ? `u:${req.user._id}` : `ip:${req.ip}`),
  message: { message: "Too many marketplace actions, please slow down" },
});

// Expensive aggregation queries (user inventory / marketplace browse)
const heavyReadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many requests, please slow down" },
});

// Legacy session migration endpoint
const sessionMigrateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many session migration attempts" },
});

// GitHub deploy webhook: prevents unauthenticated HMAC flooding on /deploy/github
const deployWebhookLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many webhook requests" },
});

module.exports = {
  authLimiter,
  rewardsLimiter,
  apiLimiter,
  gamesLimiter,
  friendRequestLimiter,
  profilePictureLimiter,
  marketplaceWriteLimiter,
  heavyReadLimiter,
  sessionMigrateLimiter,
  deployWebhookLimiter,
};
