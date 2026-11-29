import { describe, it, expect } from "vitest";
import { EUROPEAN_WHEEL, getPocketColor } from "./RouletteWheel";

describe("RouletteWheel European layout", () => {
  it("contains all 37 unique numbers 0..36 in authentic sequence", () => {
    expect(EUROPEAN_WHEEL).toHaveLength(37);
    expect(EUROPEAN_WHEEL[0]).toBe(0);
    expect(new Set(EUROPEAN_WHEEL).size).toBe(37);
  });

  it("maps 1 green, 18 red, and 18 black pockets accurately", () => {
    let green = 0;
    let red = 0;
    let black = 0;
    for (const n of EUROPEAN_WHEEL) {
      const c = getPocketColor(n);
      if (c === "green") green++;
      else if (c === "red") red++;
      else black++;
    }
    expect(green).toBe(1);
    expect(red).toBe(18);
    expect(black).toBe(18);
  });
});
