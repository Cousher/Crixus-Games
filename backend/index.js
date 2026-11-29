const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const http = require("http");
const path = require("path");
const fs = require("fs");
const socketIO = require("socket.io");
const cronJobs = require("./tasks/cronJobs");
const checkApiKey = require("./middleware/checkApiKey");
const {
  securityHeaders,
  sanitizePayload,
  createCsrfOriginGuard,
  extractSocketClientIp,
  createSocketRateLimiter,
  isValidObjectId,
  isValidImageBase64,
} = require("./middleware/security");
const {
  apiLimiter,
  deployWebhookLimiter,
} = require("./middleware/rateLimits");
const { extractSocketToken } = require("./utils/authCookie");
const { decodeBase64Avatar } = require("./utils/avatar");
const User = require("./models/User");
const jwt = require("jsonwebtoken");
const { runMigrations } = require("./migrations/runner");

require("dotenv").config();

// Fail-fast environment validation in production so the server never boots
// with missing secrets or weak JWT signing keys.
const isDevelopment = process.env.NODE_ENV === "development";
const isProduction = process.env.NODE_ENV === "production";
if (isProduction) {
  const missing = ["MONGO_URI", "JWT_SECRET", "API_KEY"].filter(
    (k) => !process.env[k] || !String(process.env[k]).trim()
  );
  if (missing.length > 0) {
    console.error(`[startup] Missing required production environment variables: ${missing.join(", ")}`);
    process.exit(1);
  }
  if (String(process.env.JWT_SECRET).length < 32) {
    console.error("[startup] JWT_SECRET must be at least 32 characters in production");
    process.exit(1);
  }
}

const app = express();
app.disable("x-powered-by");
// Behind Nginx on the same host: trust X-Forwarded-* only from loopback
app.set("trust proxy", "loopback");
app.use(securityHeaders);
const server = http.createServer(app);

// Deploy webhook is mounted first with its own rate limiter + raw body parser
// (GitHub sends neither CORS nor x-api-key) and verifies HMAC + anti-replay.
const { githubDeployHandler } = require("./deployWebhook");
app.post(
  "/deploy/github",
  deployWebhookLimiter,
  express.raw({ type: "*/*", limit: "100kb" }),
  githubDeployHandler
);

// Public liveness probe (bypasses api-key gate so uptime monitors can hit it)
app.get("/health", (_req, res) => res.json({ status: "ok", uptime: process.uptime() }));

// Cacheable public avatar endpoint so browser <img> elements can load user
// avatars directly without sending base64 blobs over Socket.IO broadcasts.
app.get("/users/:id/avatar", apiLimiter, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).end();
    }
    const user = await User.findById(req.params.id).select("profilePicture").lean();
    if (!user || typeof user.profilePicture !== "string" || !user.profilePicture.startsWith("data:image/")) {
      return res.redirect(302, "/images/logo-crixus-v2.webp");
    }
    if (!isValidImageBase64(user.profilePicture)) {
      return res.redirect(302, "/images/logo-crixus-v2.webp");
    }
    const decoded = decodeBase64Avatar(user.profilePicture);
    if (!decoded) {
      return res.redirect(302, "/images/logo-crixus-v2.webp");
    }
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Content-Type", decoded.mimeType);
    res.setHeader("Cache-Control", "public, max-age=86400, immutable");
    res.setHeader("ETag", decoded.etag);
    if (req.headers["if-none-match"] === decoded.etag) {
      return res.status(304).end();
    }
    return res.send(decoded.buffer);
  } catch {
    return res.status(500).end();
  }
});

// Allowed origins are configurable via ALLOWED_ORIGINS (comma-separated); falls
// back to the production domain so behaviour is unchanged when it isn't set.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "https://crixus.com.ar")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const isOriginAllowed = (origin) => isDevelopment || !origin || allowedOrigins.includes(origin);

const corsOrigin = (origin, callback) => {
  if (isOriginAllowed(origin)) {
    callback(null, true);
  } else {
    const err = new Error("Not allowed by CORS");
    err.status = 403;
    callback(err);
  }
};

const corsOptions = {
  origin: corsOrigin,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
  credentials: true,
};

const io = socketIO(server, {
  maxHttpBufferSize: 1e5, // 100 KB cap on WebSocket messages against memory DoS
  cors: {
    origin: corsOrigin,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    credentials: true,
  },
});

const coinFlip = require("./games/coinFlip");
const crash = require("./games/crash");
const roadMultiplayer = require("./games/roadMultiplayer");
const bigBassCrash = require("./games/bigBassCrash");
const pokerHoldem = require("./games/pokerHoldem");
const { setEconomyIo } = require("./utils/economy");
const { getRecentWins } = require("./utils/liveFeed");
setEconomyIo(io);
const userRoutes = require("./routes/userRoutes");
const caseRoutes = require("./routes/caseRoutes");
const itemRoutes = require("./routes/itemRoutes");
const marketplaceRoutes = require("./routes/marketplaceRoutes")(io);
const adminRoutes = require("./routes/adminRoutes");
const gamesRoutes = require("./routes/gamesRoutes")(io);
const friendsRoutes = require("./routes/friendsRoutes")(io);
const rewardsRoutes = require("./routes/rewardsRoutes")(io);

// Connect to MongoDB
mongoose
  .connect(process.env.MONGO_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(async () => {
    console.log("MongoDB connected");
    // apply pending data migrations (backend/migrations); never fatal
    try {
      await runMigrations();
    } catch (err) {
      console.error("[migrations] runner error:", err);
    }
  })
  .catch((err) => {
    console.error("[startup] MongoDB connection error:", err.message || err);
    if (isProduction) {
      process.exit(1);
    }
  });

// Tight global JSON body cap (100 KB); avatar upload routes mount a dedicated
// 450 KB parser locally so no other endpoint accepts oversized payloads.
const avatarBodyLimitRoutes = new Set(["/users/profilePicture", "/users/profilePicture/", "/users/register"]);
app.use((req, res, next) => {
  const limit = avatarBodyLimitRoutes.has(req.path) ? "450kb" : "100kb";
  return express.json({ limit })(req, res, next);
});
app.use(sanitizePayload);
app.use(cors(corsOptions));
app.use(createCsrfOriginGuard({ allowedOrigins, isDevelopment }));

// Browser page navigations / F5 refreshes on SPA routes that share a prefix
// with API routes (e.g. /rewards, /marketplace): serve index.html shell so
// React Router handles the page instead of hitting checkApiKey. Existence is
// cached at startup to avoid synchronous fs.existsSync on every request.
const spaIndexPath = process.env.SPA_INDEX_PATH || path.resolve(__dirname, "../dist/index.html");
let hasSpaIndex = fs.existsSync(spaIndexPath);
app.use((req, res, next) => {
  const accept = req.headers.accept || "";
  if (
    req.method === "GET" &&
    !req.headers["x-api-key"] &&
    accept.includes("text/html")
  ) {
    if (!hasSpaIndex && fs.existsSync(spaIndexPath)) {
      hasSpaIndex = true;
    }
    if (hasSpaIndex) {
      return res.sendFile(spaIndexPath);
    }
  }
  return next();
});

// Block requests without API key & apply baseline IP flood protection
app.use(checkApiKey);
app.use(apiLimiter);

// Routes
app.use("/users", userRoutes);
app.use("/cases", caseRoutes);
app.use("/items", itemRoutes);
app.use("/marketplace", marketplaceRoutes);
app.use("/admin", adminRoutes);
app.use("/games", gamesRoutes);
app.use("/friends", friendsRoutes);
app.use("/rewards", rewardsRoutes);

// Centralized Express error handler: never leaks stack traces to clients
app.use((err, _req, res, _next) => {
  if (!err) return res.status(500).json({ message: "Server error" });
  if (err.type === "entity.too.large") {
    return res.status(413).json({ message: "Payload too large" });
  }
  if (err.type === "entity.parse.failed" || err instanceof SyntaxError) {
    return res.status(400).json({ message: "Malformed JSON payload" });
  }
  if (err.status === 403 || err.message === "Not allowed by CORS") {
    return res.status(403).json({ message: "Not allowed by CORS" });
  }
  console.error("[http] unhandled error:", err.message || err);
  return res.status(err.status || 500).json({ message: "Server error" });
});

// Start the games
coinFlip(io);
crash(io);
roadMultiplayer(io);
bigBassCrash(io);
const pokerArena = pokerHoldem(io);

// Recover any orphaned Poker stacks after DB connects & flush seated stacks on shutdown
mongoose.connection.once("open", () => {
  pokerArena.recoverOrphanSessions().catch(() => {});
});
const handleGracefulShutdown = async (signal) => {
  console.log(`Received ${signal}, flushing seated poker stacks...`);
  try {
    await pokerArena.gracefulShutdown();
  } catch (err) {
    console.error("Error during graceful shutdown:", err);
  }
  process.exit(0);
};
process.once("SIGTERM", () => handleGracefulShutdown("SIGTERM"));
process.once("SIGINT", () => handleGracefulShutdown("SIGINT"));

// Start the cron jobs
cronJobs.startCronJobs(io);

const port = process.env.PORT || 5000;

server.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});

let onlineUsers = 0;
const socketsPerIp = new Map();
const MAX_SOCKETS_PER_IP = 15;

function releaseIpSlot(ip) {
  const nextCount = (socketsPerIp.get(ip) || 1) - 1;
  if (nextCount <= 0) socketsPerIp.delete(ip);
  else socketsPerIp.set(ip, nextCount);
}

// Optional auth: a valid HttpOnly cookie (or fallback handshake auth token) with
// matching tokenVersion binds socket.userId; anonymous sockets may still watch
// games but the game handlers ignore any client-supplied identity.
io.use(async (socket, next) => {
  const ip = extractSocketClientIp(socket);
  const activeForIp = socketsPerIp.get(ip) || 0;
  if (activeForIp >= MAX_SOCKETS_PER_IP) {
    return next(new Error("Too many connections"));
  }
  // Reserve the IP slot synchronously BEFORE any `await` so concurrent
  // handshake bursts cannot bypass MAX_SOCKETS_PER_IP.
  socketsPerIp.set(ip, activeForIp + 1);
  socket.clientIp = ip;
  socket._ipSlotReserved = true;

  try {
    const token = extractSocketToken(socket);
    if (typeof token === "string" && token.length > 0) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ["HS256"],
      });
      const user = await User.findById(decoded.userId).select("tokenVersion").lean();
      if (user) {
        const userTv = typeof user.tokenVersion === "number" ? user.tokenVersion : 0;
        const tokenTv = typeof decoded.tv === "number" ? decoded.tv : 0;
        if (tokenTv === userTv) {
          socket.userId = decoded.userId;
        }
      }
    }
  } catch {
    // invalid/expired/revoked token: continue unauthenticated
  }
  socket.isRateLimited = createSocketRateLimiter({ maxEvents: 20, windowMs: 5000 });
  return next();
});

io.on("connection", (socket) => {
  const ip = socket.clientIp || "unknown";
  if (!socket._ipSlotReserved) {
    socketsPerIp.set(ip, (socketsPerIp.get(ip) || 0) + 1);
    socket._ipSlotReserved = true;
  }
  onlineUsers++;
  io.emit("onlineUsers", onlineUsers);
  socket.emit("liveFeed:history", getRecentWins(20));

  // join the authenticated user's private room for targeted updates
  if (socket.userId) {
    socket.join(socket.userId.toString());
  }

  socket.on("disconnect", () => {
    if (socket._ipSlotReserved) {
      releaseIpSlot(ip);
      socket._ipSlotReserved = false;
    }
    onlineUsers = Math.max(0, onlineUsers - 1);
    io.emit("onlineUsers", onlineUsers);
  });
});
