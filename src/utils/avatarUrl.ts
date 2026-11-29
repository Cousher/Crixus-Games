const FALLBACK_AVATAR = "/images/logo-crixus-v2.webp";

/**
 * Resolves a player avatar URL cleanly in both production (same origin) and
 * local development (`VITE_BASE_URL = http://localhost:5000`).
 */
export function resolveAvatarUrl(src?: string | null): string {
  if (!src || typeof src !== "string") return FALLBACK_AVATAR;
  const trimmed = src.trim();
  if (!trimmed) return FALLBACK_AVATAR;
  if (trimmed.startsWith("/users/")) {
    const base = (import.meta.env.VITE_BASE_URL || "").replace(/\/+$/, "");
    return base ? `${base}${trimmed}` : trimmed;
  }
  return trimmed;
}

export { FALLBACK_AVATAR };
