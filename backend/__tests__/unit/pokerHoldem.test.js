const {
  createDeck,
  evaluateBestHand,
  compareHands,
  evaluatePreFlopStrength,
  computeSidePots,
} = require("../../games/pokerHandEvaluator");
const {
  shuffleDeckFair,
  decideBotAction,
  computeHandRakePolicy,
} = require("../../games/pokerHoldem");

const c = (rank, suit) => ({ rank, suit });

describe("Texas Hold'em Hand Evaluator, Fair Shuffle & Side Pots", () => {
  test("standard deck has 52 unique cards and fair shuffle is deterministic", () => {
    const deck = createDeck();
    expect(deck).toHaveLength(52);
    const s1 = shuffleDeckFair("seed-holdem-1", 7);
    const s2 = shuffleDeckFair("seed-holdem-1", 7);
    expect(s1).toEqual(s2);
    expect(new Set(s1.map((x) => `${x.rank}${x.suit}`)).size).toBe(52);
  });

  test("correctly ranks Royal Flush > Straight Flush > Quads > Full House > Flush > Straight (incl. Wheel) > Trips > Two Pair > Pair > High Card", () => {
    const royal = evaluateBestHand([c(14, "s"), c(13, "s"), c(12, "s"), c(11, "s"), c(10, "s"), c(2, "d"), c(3, "c")]);
    const sf = evaluateBestHand([c(9, "h"), c(8, "h"), c(7, "h"), c(6, "h"), c(5, "h"), c(14, "c"), c(2, "s")]);
    const quads = evaluateBestHand([c(13, "s"), c(13, "h"), c(13, "d"), c(13, "c"), c(14, "s"), c(4, "d"), c(2, "c")]);
    const full = evaluateBestHand([c(11, "s"), c(11, "h"), c(11, "d"), c(9, "c"), c(9, "s"), c(4, "d"), c(2, "c")]);
    const flush = evaluateBestHand([c(14, "d"), c(11, "d"), c(8, "d"), c(5, "d"), c(2, "d"), c(13, "c"), c(13, "s")]);
    const wheel = evaluateBestHand([c(14, "s"), c(2, "h"), c(3, "d"), c(4, "c"), c(5, "s"), c(12, "d"), c(9, "c")]);
    const trips = evaluateBestHand([c(8, "s"), c(8, "h"), c(8, "d"), c(14, "c"), c(10, "s"), c(4, "d"), c(2, "c")]);
    const twoPair = evaluateBestHand([c(12, "s"), c(12, "h"), c(7, "d"), c(7, "c"), c(14, "s"), c(3, "d"), c(2, "c")]);
    const pair = evaluateBestHand([c(10, "s"), c(10, "h"), c(14, "d"), c(9, "c"), c(4, "s"), c(3, "d"), c(2, "c")]);
    const high = evaluateBestHand([c(14, "s"), c(12, "h"), c(9, "d"), c(6, "c"), c(4, "s"), c(3, "d"), c(2, "c")]);

    const ordered = [royal, sf, quads, full, flush, wheel, trips, twoPair, pair, high];
    expect(ordered.map((h) => h.category)).toEqual([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    for (let i = 0; i < ordered.length - 1; i++) {
      expect(compareHands(ordered[i], ordered[i + 1])).toBeGreaterThan(0);
    }
    expect(wheel.tiebreakers[0]).toBe(5); // Ace-low wheel is 5-high straight
  });

  test("computeSidePots splits main pot and side pots accurately for short-stack all-ins", () => {
    const pots = computeSidePots([
      { seatIndex: 0, contributed: 100, folded: false }, // short all-in
      { seatIndex: 1, contributed: 300, folded: false },
      { seatIndex: 2, contributed: 300, folded: false },
      { seatIndex: 3, contributed: 50, folded: true }, // folded blind
    ]);
    // Main pot: 50*4 + 50*3 = 350 eligible [0,1,2]; Side pot: 200*2 = 400 eligible [1,2]
    expect(pots).toHaveLength(2);
    expect(pots[0]).toEqual({ amount: 350, eligibleSeats: [0, 1, 2] });
    expect(pots[1]).toEqual({ amount: 400, eligibleSeats: [1, 2] });
  });

  test("pre-flop strength ranks AA >> 72o and Gladiator Bot returns legal actions", () => {
    const aa = evaluatePreFlopStrength(c(14, "s"), c(14, "h"));
    const trash = evaluatePreFlopStrength(c(7, "s"), c(2, "d"));
    expect(aa).toBeGreaterThan(0.9);
    expect(trash).toBeLessThan(0.25);

    const decision = decideBotAction(
      {
        holeCards: [c(14, "s"), c(14, "h")],
        roundBet: 10,
        chips: 500,
        botMeta: { agg: 0.65, tight: 0.5 },
      },
      {
        currentBet: 10,
        minRaise: 10,
        smallBlind: 5,
        bigBlind: 10,
        pot: 25,
        communityCards: [],
      }
    );
    expect(["check", "raise", "call", "fold"]).toContain(decision.action);
  });

  test("computeHandRakePolicy applies stronger rake on bot hands and closes 0%-rake pre-flop laundering", () => {
    const tbl = { bigBlind: 200, pot: 4000, communityCards: [] };
    // Pre-flop big pot (> 6 BB) now charges rake even if won by fold
    expect(computeHandRakePolicy(tbl, true, false)).toEqual({ rate: 0.015, cap: 600 });
    expect(computeHandRakePolicy(tbl, true, true)).toEqual({ rate: 0.03, cap: 1000 });
    // Post-flop contested pot: 3%/3BB PvP vs 5%/6BB with bots
    const flopTbl = { bigBlind: 200, pot: 4000, communityCards: [c(14, "s"), c(9, "h"), c(2, "d")] };
    expect(computeHandRakePolicy(flopTbl, false, false)).toEqual({ rate: 0.03, cap: 600 });
    expect(computeHandRakePolicy(flopTbl, false, true)).toEqual({ rate: 0.05, cap: 1200 });
    // Small pre-flop blind steal (<= 6 BB) stays rake-free
    const tinyTbl = { bigBlind: 200, pot: 600, communityCards: [] };
    expect(computeHandRakePolicy(tinyTbl, true, false)).toEqual({ rate: 0, cap: 0 });
  });

  test("MDF bot defense calls down Top Pair / Overpair against huge post-flop overbets", () => {
    const decision = decideBotAction(
      {
        holeCards: [c(14, "s"), c(13, "s")], // Top Pair Top Kicker on A-9-4 rainbow
        roundBet: 0,
        chips: 10000,
        botMeta: { agg: 0.6, tight: 0.55 },
      },
      {
        currentBet: 4000, // 4x pot overbet bluff
        minRaise: 4000,
        smallBlind: 100,
        bigBlind: 200,
        pot: 1000,
        communityCards: [c(14, "h"), c(9, "d"), c(4, "c")],
      }
    );
    expect(["call", "raise"]).toContain(decision.action);
  });

  test("socket handlers survive null and malformed payloads without throwing", () => {
    const listeners = {};
    const fakeSocket = {
      userId: null,
      join: jest.fn(),
      leave: jest.fn(),
      emit: jest.fn(),
      on: (ev, fn) => {
        listeners[ev] = fn;
      },
    };
    let onConnect;
    const fakeIo = {
      on: (ev, fn) => {
        if (ev === "connection") onConnect = fn;
      },
      to: () => ({ emit: jest.fn() }),
      emit: jest.fn(),
    };
    const pokerHoldemGame = require("../../games/pokerHoldem");
    const arena = pokerHoldemGame(fakeIo);
    onConnect(fakeSocket);

    const ack = jest.fn();
    expect(() => listeners["poker:joinTable"](null)).not.toThrow();
    expect(() => listeners["poker:sit"](null, ack)).not.toThrow();
    expect(() => listeners["poker:stand"](null, ack)).not.toThrow();
    expect(() => listeners["poker:rebuy"](null, ack)).not.toThrow();
    expect(() => listeners["poker:setBots"](null, ack)).not.toThrow();
    expect(() => listeners["poker:action"](null, ack)).not.toThrow();
    expect(ack).toHaveBeenCalledWith({ ok: false, message: "Login required" });

    for (const t of arena.tables.values()) {
      if (t.turnTimer) clearTimeout(t.turnTimer);
      if (t.phaseTimer) clearTimeout(t.phaseTimer);
    }
  });
});
