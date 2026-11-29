const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const DELIVERY_TTL_MS = 10 * 60 * 1000; // 10 minutes anti-replay window
const MAX_DELIVERY_ENTRIES = 500;
const DEPLOY_COOLDOWN_MS = 60 * 1000; // minimum 60s between deploys to prevent overlapping runs

const seenDeliveries = new Map();
let lastDeployAt = 0;

function pruneDeliveries(now) {
  for (const [id, ts] of seenDeliveries.entries()) {
    if (now - ts >= DELIVERY_TTL_MS) {
      seenDeliveries.delete(id);
    }
  }
  while (seenDeliveries.size >= MAX_DELIVERY_ENTRIES) {
    const oldest = seenDeliveries.keys().next().value;
    if (!oldest) break;
    seenDeliveries.delete(oldest);
  }
}

// Receives GitHub push webhooks and triggers the fixed deploy script. Mounted
// before the CORS / api-key gates (GitHub sends neither) with its own rate limit,
// HMAC-SHA256 verification, replay deduplication, and concurrency cooldown.
const githubDeployHandler = (req, res) => {
  const secret = process.env.DEPLOY_WEBHOOK_SECRET;
  if (!secret) {
    return res.status(503).send("deploy webhook not configured");
  }

  if (!Buffer.isBuffer(req.body)) {
    return res.status(400).send("raw body required");
  }

  const signature = req.headers && req.headers["x-hub-signature-256"];
  if (typeof signature !== "string" || !signature.startsWith("sha256=")) {
    return res.status(401).send("bad signature");
  }

  const expected =
    "sha256=" + crypto.createHmac("sha256", secret).update(req.body).digest("hex");

  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return res.status(401).send("bad signature");
  }

  const now = Date.now();
  const deliveryId = req.headers["x-github-delivery"];
  if (typeof deliveryId === "string" && deliveryId.trim()) {
    pruneDeliveries(now);
    const normalizedId = deliveryId.trim().slice(0, 128);
    if (seenDeliveries.has(normalizedId)) {
      return res.status(200).send("duplicate delivery ignored");
    }
    seenDeliveries.set(normalizedId, now);
  }

  const event = req.headers["x-github-event"];
  if (event === "ping") {
    return res.status(200).send("pong");
  }

  let payload = {};
  try {
    payload = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.status(400).send("bad payload");
  }

  if (event !== "push" || payload.ref !== "refs/heads/main") {
    return res.status(202).send("ignored");
  }

  if (now - lastDeployAt < DEPLOY_COOLDOWN_MS) {
    return res.status(202).send("deploy already in progress");
  }
  lastDeployAt = now;

  res.status(202).send("deploying");

  // Run fully detached without shell interpolation so the backend restart inside
  // the deploy script cannot kill the deploy mid-flight.
  const homeDir = os.homedir();
  const script = path.join(homeDir, "deploy-kani.sh");
  const logPath = path.join(homeDir, "deploy-kani.log");
  let logFd = "ignore";
  try {
    logFd = fs.openSync(logPath, "a");
  } catch {
    logFd = "ignore";
  }

  const child = spawn("setsid", ["bash", script], {
    detached: true,
    stdio: ["ignore", logFd, logFd],
  });
  if (child && typeof child.unref === "function") {
    child.unref();
  }
  if (typeof logFd === "number") {
    try {
      fs.closeSync(logFd);
    } catch {
      // ignore close errors
    }
  }
};

const _resetState = () => {
  seenDeliveries.clear();
  lastDeployAt = 0;
};

module.exports = { githubDeployHandler, _resetState };
