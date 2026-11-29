#!/usr/bin/env node
/**
 * Safe production environment checker (never prints secret values).
 * Usage: `cd backend && npm run check-env`
 */
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const checks = [
  { key: "NODE_ENV", required: true, check: (v) => v === "production", hint: "should be 'production' on live server" },
  { key: "MONGO_URI", required: true, check: (v) => v.length >= 16, hint: "must be a valid MongoDB URI" },
  { key: "JWT_SECRET", required: true, check: (v) => v.length >= 32, hint: "must be at least 32 characters" },
  { key: "API_KEY", required: true, check: (v) => v.length >= 16, hint: "must be at least 16 characters" },
  { key: "ALLOWED_ORIGINS", required: false, check: (v) => v.startsWith("https://"), hint: "should list https:// origin(s)" },
  { key: "GOOGLE_CLIENT_ID", required: false, check: (v) => v.length >= 16, hint: "required for Google Sign-In" },
  { key: "DEPLOY_WEBHOOK_SECRET", required: false, check: (v) => v.length >= 24, hint: "recommended >= 24 chars for /deploy/github" },
];

let failed = false;
console.log("Crixus Games — Backend Environment Check\n");
for (const c of checks) {
  const raw = process.env[c.key];
  const val = typeof raw === "string" ? raw.trim() : "";
  const ok = val.length > 0 && c.check(val);
  const status = ok ? "OK  " : c.required ? "FAIL" : "WARN";
  if (!ok && c.required) failed = true;
  console.log(`  [${status}] ${c.key.padEnd(24)} (${val.length} chars)${ok ? "" : ` — ${c.hint}`}`);
}

console.log("");
if (failed) {
  console.error("Production environment check FAILED. Fix the [FAIL] items before starting in production.");
  process.exit(1);
}
console.log("Production environment check PASSED.");
