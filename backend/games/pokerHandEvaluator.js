/**
 * Pure Texas Hold'em 5-to-7-card Hand Evaluator & Pre-Flop Strength Scorer.
 * Card format: { rank: 2..14 (14=Ace), suit: "s"|"h"|"d"|"c" }
 */

const SUITS = ["s", "h", "d", "c"];
const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

const HAND_NAMES = {
  9: { es: "Escalera Real", en: "Royal Flush" },
  8: { es: "Escalera de Color", en: "Straight Flush" },
  7: { es: "Póker", en: "Four of a Kind" },
  6: { es: "Full House", en: "Full House" },
  5: { es: "Color", en: "Flush" },
  4: { es: "Escalera", en: "Straight" },
  3: { es: "Trío", en: "Three of a Kind" },
  2: { es: "Doble Par", en: "Two Pair" },
  1: { es: "Par", en: "One Pair" },
  0: { es: "Carta Alta", en: "High Card" },
};

function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

function encodeScore(category, tiebreakers) {
  // Base-15 positional encoding fits cleanly inside IEEE-754 safe integer (< 2^53)
  // Max value: 9 * 15^5 + 14 * 15^4 + ... ~= 7.59e6
  let s = category;
  for (let i = 0; i < 5; i++) {
    s = s * 15 + (tiebreakers[i] || 0);
  }
  return s;
}

function evaluateFiveCards(cards) {
  const sorted = cards.slice().sort((a, b) => b.rank - a.rank);
  const ranks = sorted.map((c) => c.rank);
  const isFlush = sorted.every((c) => c.suit === sorted[0].suit);

  // Check straight (including Wheel A-5-4-3-2)
  let isStraight = false;
  let straightHigh = ranks[0];
  const uniqueRanks = Array.from(new Set(ranks));
  if (uniqueRanks.length === 5) {
    if (uniqueRanks[0] - uniqueRanks[4] === 4) {
      isStraight = true;
      straightHigh = uniqueRanks[0];
    } else if (
      uniqueRanks[0] === 14 &&
      uniqueRanks[1] === 5 &&
      uniqueRanks[2] === 4 &&
      uniqueRanks[3] === 3 &&
      uniqueRanks[4] === 2
    ) {
      isStraight = true;
      straightHigh = 5;
    }
  }

  // Group counts by rank, sorted by (count DESC, rank DESC)
  const countsMap = new Map();
  for (const r of ranks) countsMap.set(r, (countsMap.get(r) || 0) + 1);
  const groups = Array.from(countsMap.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  let category = 0;
  let tiebreakers = [];

  if (isFlush && isStraight) {
    category = straightHigh === 14 ? 9 : 8;
    tiebreakers = [straightHigh];
  } else if (groups[0][1] === 4) {
    category = 7;
    tiebreakers = [groups[0][0], groups[1][0]];
  } else if (groups[0][1] === 3 && groups[1][1] === 2) {
    category = 6;
    tiebreakers = [groups[0][0], groups[1][0]];
  } else if (isFlush) {
    category = 5;
    tiebreakers = ranks;
  } else if (isStraight) {
    category = 4;
    tiebreakers = [straightHigh];
  } else if (groups[0][1] === 3) {
    category = 3;
    tiebreakers = [groups[0][0], groups[1][0], groups[2][0]];
  } else if (groups[0][1] === 2 && groups[1][1] === 2) {
    category = 2;
    tiebreakers = [groups[0][0], groups[1][0], groups[2][0]];
  } else if (groups[0][1] === 2) {
    category = 1;
    tiebreakers = [groups[0][0], groups[1][0], groups[2][0], groups[3][0]];
  } else {
    category = 0;
    tiebreakers = ranks;
  }

  return {
    category,
    score: encodeScore(category, tiebreakers),
    tiebreakers,
    nameEs: HAND_NAMES[category].es,
    nameEn: HAND_NAMES[category].en,
    bestCards: sorted,
  };
}

/**
 * Finds the best 5-card Texas Hold'em hand from 5, 6, or 7 cards.
 */
function evaluateBestHand(cards) {
  if (!Array.isArray(cards) || cards.length < 5) {
    return null;
  }
  if (cards.length === 5) {
    return evaluateFiveCards(cards);
  }

  let best = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const candidate = evaluateFiveCards([
              cards[a],
              cards[b],
              cards[c],
              cards[d],
              cards[e],
            ]);
            if (!best || candidate.score > best.score) {
              best = candidate;
            }
          }
        }
      }
    }
  }
  return best;
}

function compareHands(handA, handB) {
  if (!handA && !handB) return 0;
  if (!handA) return -1;
  if (!handB) return 1;
  return handA.score - handB.score;
}

/**
 * Fast normalized pre-flop strength score (0..1) inspired by Chen Formula
 * so Gladiator Bots play authentic tight-aggressive / balanced Hold'em ranges.
 */
function evaluatePreFlopStrength(c1, c2) {
  if (!c1 || !c2) return 0.2;
  const high = Math.max(c1.rank, c2.rank);
  const low = Math.min(c1.rank, c2.rank);
  const suited = c1.suit === c2.suit;
  const pair = high === low;
  const gap = high - low;

  const baseScore = (r) => {
    if (r === 14) return 10;
    if (r === 13) return 8;
    if (r === 12) return 7;
    if (r === 11) return 6;
    return r / 2;
  };

  let pts = baseScore(high);
  if (pair) {
    pts = Math.max(5, pts * 2);
  } else {
    if (suited) pts += 2;
    if (gap === 2) pts -= 1;
    else if (gap === 3) pts -= 2;
    else if (gap === 4) pts -= 4;
    else if (gap >= 5) pts -= 5;
    if (gap <= 2 && high < 12) pts += 1;
  }

  // Normalize roughly from [-1..20] -> [0.05..0.99]
  return Math.max(0.05, Math.min(0.99, (pts + 1) / 21));
}

/**
 * Computes main + side pots from each player's total contribution to the hand.
 * contributions: Array<{ seatIndex, contributed, folded }>
 */
function computeSidePots(contributions) {
  const positive = contributions
    .filter((c) => c.contributed > 0)
    .map((c) => ({ ...c }));
  if (positive.length === 0) return [];

  const levels = Array.from(new Set(positive.map((c) => c.contributed))).sort((a, b) => a - b);
  const pots = [];
  let prev = 0;

  for (const level of levels) {
    const slice = level - prev;
    if (slice <= 0) continue;
    let amount = 0;
    const eligibleSeats = [];
    for (const p of positive) {
      if (p.contributed >= level) {
        amount += slice;
        if (!p.folded) eligibleSeats.push(p.seatIndex);
      }
    }
    if (amount > 0) {
      // Merge with previous pot if exact same eligible seats
      const last = pots[pots.length - 1];
      if (
        last &&
        last.eligibleSeats.length === eligibleSeats.length &&
        last.eligibleSeats.every((s, idx) => s === eligibleSeats[idx])
      ) {
        last.amount += amount;
      } else {
        pots.push({ amount, eligibleSeats });
      }
    }
    prev = level;
  }
  return pots;
}

module.exports = {
  SUITS,
  RANKS,
  HAND_NAMES,
  createDeck,
  evaluateFiveCards,
  evaluateBestHand,
  compareHands,
  evaluatePreFlopStrength,
  computeSidePots,
};
