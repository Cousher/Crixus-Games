const roulette = require("../../games/roulette");

describe("European Roulette engine", () => {
  test("wheel contains all 37 unique numbers 0..36", () => {
    expect(roulette.EUROPEAN_WHEEL).toHaveLength(37);
    const set = new Set(roulette.EUROPEAN_WHEEL);
    expect(set.size).toBe(37);
    for (let n = 0; n <= 36; n++) {
      expect(set.has(n)).toBe(true);
    }
  });

  test("colors map cleanly: 1 green, 18 red, 18 black", () => {
    let g = 0, r = 0, b = 0;
    for (let n = 0; n <= 36; n++) {
      const c = roulette.getColor(n);
      if (c === "green") g++;
      else if (c === "red") r++;
      else if (c === "black") b++;
    }
    expect(g).toBe(1);
    expect(r).toBe(18);
    expect(b).toBe(18);
    expect(roulette.getColor(0)).toBe("green");
    expect(roulette.getColor(1)).toBe("red");
    expect(roulette.getColor(2)).toBe("black");
  });

  test("Provably Fair deriveSpinNumber is deterministic and in range 0..36", () => {
    const a = roulette.deriveSpinNumber("seed-abc-123", "player1");
    const b = roulette.deriveSpinNumber("seed-abc-123", "player1");
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThanOrEqual(36);
  });

  test("validateBet & evaluateBets compute exact European payouts across inside/outside bets", () => {
    const bets = [
      roulette.validateBet({ type: "straight", value: 17, amount: 10 }), // 36x -> 360
      roulette.validateBet({ type: "split", numbers: [17, 20], amount: 10 }), // 18x -> 180
      roulette.validateBet({ type: "corner", numbers: [16, 17, 19, 20], amount: 10 }), // 9x -> 90
      roulette.validateBet({ type: "black", amount: 50 }), // 17 is black -> 2x -> 100
      roulette.validateBet({ type: "red", amount: 50 }), // loses
      roulette.validateBet({ type: "dozen", value: 2, amount: 25 }), // 13..24 -> 3x -> 75
      roulette.validateBet({ type: "column", value: 2, amount: 25 }), // 17%3=2 -> 3x -> 75
    ];

    const res = roulette.evaluateBets(bets, 17);
    expect(res.totalBet).toBe(180);
    expect(res.totalPayout).toBe(360 + 180 + 90 + 100 + 0 + 75 + 75);

    // Zero beats all outside bets (red, black, dozen, column, even, odd, low, high)
    const zeroRes = roulette.evaluateBets(bets, 0);
    expect(zeroRes.totalPayout).toBe(0);
  });

  test("rejects malformed or out-of-range bets", () => {
    expect(() => roulette.validateBet({ type: "straight", value: 37, amount: 10 })).toThrow();
    expect(() => roulette.validateBet({ type: "straight", value: 7, amount: 0 })).toThrow();
    expect(() => roulette.validateBet({ type: "split", numbers: [5, 5], amount: 10 })).toThrow();
    expect(() => roulette.validateBet({ type: "dozen", value: 4, amount: 10 })).toThrow();
    expect(() => roulette.validateBet({ type: "hack", amount: 10 })).toThrow();
  });
});
