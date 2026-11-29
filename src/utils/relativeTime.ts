// Zero-dependency relative time formatter using native Intl.RelativeTimeFormat
// (replaces moment.js + locale bundles in the Header chunk).

const UNITS: Array<{ unit: Intl.RelativeTimeFormatUnit; seconds: number }> = [
  { unit: "year", seconds: 31536000 },
  { unit: "month", seconds: 2592000 },
  { unit: "week", seconds: 604800 },
  { unit: "day", seconds: 86400 },
  { unit: "hour", seconds: 3600 },
  { unit: "minute", seconds: 60 },
  { unit: "second", seconds: 1 },
];

export function isWithinHours(dateInput: string | number | Date, hours: number, nowMs = Date.now()): boolean {
  const ts = new Date(dateInput).getTime();
  if (!Number.isFinite(ts)) return false;
  return Math.abs(nowMs - ts) < hours * 3600 * 1000;
}

export function formatRelativeTime(
  dateInput: string | number | Date,
  lang: "es" | "en" = "es",
  nowMs = Date.now()
): string {
  const ts = new Date(dateInput).getTime();
  if (!Number.isFinite(ts)) return "";

  const diffSeconds = Math.round((ts - nowMs) / 1000);
  const absSeconds = Math.abs(diffSeconds);

  if (absSeconds < 45) {
    return lang === "en" ? "just now" : "hace unos segundos";
  }

  const locale = lang === "en" ? "en-US" : "es-AR";
  const rtf =
    typeof Intl !== "undefined" && typeof Intl.RelativeTimeFormat === "function"
      ? new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
      : null;

  for (const { unit, seconds } of UNITS) {
    if (absSeconds >= seconds || unit === "second") {
      const value = Math.round(diffSeconds / seconds);
      if (rtf) {
        return rtf.format(value, unit);
      }
      const absVal = Math.abs(value);
      return lang === "en" ? `${absVal} ${unit}${absVal === 1 ? "" : "s"} ago` : `hace ${absVal} ${unit}`;
    }
  }

  return "";
}
