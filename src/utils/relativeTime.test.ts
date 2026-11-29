import { describe, expect, it } from "vitest";
import { formatRelativeTime, isWithinHours } from "./relativeTime";

describe("relativeTime utilities", () => {
  const baseNow = new Date("2026-11-29T18:00:00Z").getTime();

  it("checks whether a date falls within the last N hours", () => {
    expect(isWithinHours(baseNow - 2 * 3600 * 1000, 24, baseNow)).toBe(true);
    expect(isWithinHours(baseNow - 30 * 3600 * 1000, 24, baseNow)).toBe(false);
    expect(isWithinHours("not-a-date", 24, baseNow)).toBe(false);
  });

  it("formats recent and past timestamps in Spanish and English", () => {
    expect(formatRelativeTime(baseNow - 10 * 1000, "es", baseNow)).toBe("hace unos segundos");
    expect(formatRelativeTime(baseNow - 10 * 1000, "en", baseNow)).toBe("just now");
    expect(formatRelativeTime(baseNow - 5 * 60 * 1000, "es", baseNow)).toMatch(/5/);
    expect(formatRelativeTime(baseNow - 3 * 3600 * 1000, "en", baseNow)).toMatch(/3.*hour/i);
  });
});
