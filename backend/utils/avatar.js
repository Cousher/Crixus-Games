const crypto = require("crypto");

const DEFAULT_AVATAR = "/images/logo-crixus-v2.webp";

/**
 * Converts a user's stored `profilePicture` into a lightweight URL safe for
 * Socket.IO broadcasts, live feeds, and Duel snapshots so multi-hundred-KB
 * base64 data URIs are never amplified across connected clients.
 *
 * - External URLs (`https://...`) and local assets (`/images/...`) pass through.
 * - Inline `data:image/...` strings are mapped to the cacheable avatar endpoint
 *   `/users/<id>/avatar?v=<shortHash>`.
 */
function publicAvatarUrl(userOrId, rawPicture) {
  let userId = null;
  let pic = rawPicture;

  if (userOrId && typeof userOrId === "object" && !Buffer.isBuffer(userOrId)) {
    userId = userOrId._id || userOrId.id || null;
    if (pic === undefined) pic = userOrId.profilePicture;
  } else {
    userId = userOrId;
  }

  if (typeof pic !== "string" || !pic.trim()) {
    return DEFAULT_AVATAR;
  }

  const trimmed = pic.trim();
  if (trimmed.startsWith("data:image/")) {
    if (!userId) return DEFAULT_AVATAR;
    const version = crypto.createHash("sha256").update(trimmed).digest("hex").slice(0, 10);
    return `/users/${userId.toString()}/avatar?v=${version}`;
  }

  return trimmed;
}

/**
 * Decodes a validated base64 image data URI into `{ mimeType, buffer, etag }`.
 * Returns `null` if the string is not a valid PNG/JPEG base64 image.
 */
function decodeBase64Avatar(dataUri) {
  if (typeof dataUri !== "string") return null;
  const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUri);
  if (!match) return null;
  const mime = match[1] === "png" ? "image/png" : "image/jpeg";
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length < 4) return null;
  const etag = `"${crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 16)}"`;
  return { mimeType: mime, buffer, etag };
}

module.exports = {
  DEFAULT_AVATAR,
  publicAvatarUrl,
  decodeBase64Avatar,
};
