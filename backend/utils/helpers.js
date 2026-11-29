// Shared lightweight backend utilities (DRY across routes & game engines).

const ALLOWED_RARITIES = new Set(["1", "2", "3", "4", "5"]);

/**
 * Escapes all RegExp metacharacters in user-supplied search strings so
 * dynamic MongoDB `$regex` queries cannot suffer ReDoS or pattern injection.
 */
const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Truncates a numeric value to 2 decimal places toward zero (safe for payouts
 * and multipliers without IEEE-754 floating-point upward drift).
 */
const round2 = (n) => Math.floor(n * 100) / 100;

module.exports = {
  ALLOWED_RARITIES,
  escapeRegex,
  round2,
};
