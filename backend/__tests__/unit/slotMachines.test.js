const sm = require("../../games/slotMachines");

describe("New AAA Slot Machines (Cascade 6x5, Video 5x3, Hold & Win)", () => {
  test("Provably Fair RNG produces deterministic identical results for identical seeds", () => {
    const r1 = sm.createFairRng("server-seed-xyz", "client-1", "cascade");
    const r2 = sm.createFairRng("server-seed-xyz", "client-1", "cascade");
    const out1 = sm.playCascade(r1, 50);
    const out2 = sm.playCascade(r2, 50);
    expect(out1).toEqual(out2);
  });

  test("Cascade 6x5 always returns 30-cell tumble grids and valid multipliers", () => {
    const rng = sm.createFairRng("cascade-test-seed", "c1", "cascade");
    const res = sm.playCascade(rng, 20);
    expect(res.machine).toBe("cascade");
    expect(res.baseSpin.tumbles.length).toBeGreaterThanOrEqual(1);
    for (const step of res.baseSpin.tumbles) {
      expect(step.grid).toHaveLength(30);
    }
    expect(res.totalPayout).toBeGreaterThanOrEqual(0);
  });

  test("Video 5x3 returns 15-cell grids, 20 paylines, and expands middle-reel wilds", () => {
    expect(sm.VIDEO_PAYLINES).toHaveLength(20);
    const rng = sm.createFairRng("video-test-seed", "c1", "video5x3");
    const res = sm.playVideo5x3(rng, 25);
    expect(res.machine).toBe("video5x3");
    expect(res.baseSpin.rawGrid).toHaveLength(15);
    expect(res.baseSpin.evalGrid).toHaveLength(15);
    for (const col of res.baseSpin.expandedCols) {
      expect([1, 2, 3]).toContain(col);
      expect(res.baseSpin.evalGrid[0 * 5 + col]).toBe("wild");
      expect(res.baseSpin.evalGrid[1 * 5 + col]).toBe("wild");
      expect(res.baseSpin.evalGrid[2 * 5 + col]).toBe("wild");
    }
  });

  test("Hold & Win returns 15-cell base grid and valid respin sequence when 5+ coins land", () => {
    let triggered = null;
    for (let i = 0; i < 400; i++) {
      const rng = sm.createFairRng(`hw-seed-${i}`, "c1", "holdwin");
      const res = sm.playHoldWin(rng, 10);
      expect(res.baseSpin.grid).toHaveLength(15);
      if (res.triggeredHoldWin) {
        triggered = res;
        break;
      }
    }
    expect(triggered).not.toBeNull();
    expect(triggered.holdWinBonus.lockedCount).toBeGreaterThanOrEqual(5);
    expect(triggered.holdWinBonus.steps.length).toBeGreaterThanOrEqual(3);
    expect(triggered.holdWinBonus.bonusTotalPayout).toBeGreaterThan(0);
  });

  test("caps MAX_BET at $5,000 and MAX_PAYOUT at $2,500,000 so GRAND 500x never truncates", () => {
    expect(sm.MAX_BET).toBe(5000);
    expect(sm.MAX_PAYOUT).toBe(2500000);
    expect(sm.MAX_BET * 500).toBeLessThanOrEqual(sm.MAX_PAYOUT);
  });
});
