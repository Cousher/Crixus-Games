const crypto = require("crypto");
const { chargeUser, creditUser } = require("../utils/economy");
const { trackMission, MIN_MISSION_BET } = require("../utils/missions");
const { recordLiveWin } = require("../utils/liveFeed");

// Authentic European Single-Zero Wheel Sequence (37 pockets, 97.30% RTP)
const EUROPEAN_WHEEL = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

const MIN_BET = 1;
const MAX_TOTAL_BET = 25000;
const MAX_BETS_PER_SPIN = 64;
const MAX_COVERED_NUMBERS = 30;
const MAX_PAYOUT = 1000000;

function getColor(num) {
  if (num === 0) return "green";
  return RED_NUMBERS.has(num) ? "red" : "black";
}

function deriveSpinNumber(serverSeed, clientSeed = "crixus") {
  const hmac = crypto
    .createHmac("sha256", serverSeed)
    .update(`${clientSeed}:roulette:v1`)
    .digest("hex");
  const slice = parseInt(hmac.slice(0, 13), 16); // 52 bits
  const u = slice / 0x10000000000000;
  return Math.floor(u * 37);
}

function fairnessHash(serverSeed) {
  return crypto.createHash("sha256").update(serverSeed).digest("hex");
}

function sanitizeClientSeed(raw) {
  if (typeof raw !== "string") return "crixus";
  const cleaned = raw.trim().slice(0, 48).replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned || "crixus";
}

/**
 * Validates and normalizes a single European roulette bet entry.
 * Returns { type, value, numbers, amount, multiplier } or throws an Error.
 */
function validateBet(rawBet) {
  if (!rawBet || typeof rawBet !== "object") {
    throw new Error("Invalid bet entry");
  }

  const type = String(rawBet.type || "").toLowerCase();
  const amount = Number(rawBet.amount);
  if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount < MIN_BET || amount > MAX_TOTAL_BET) {
    throw new Error("Invalid bet amount");
  }

  const parseUniqueNumbers = (arr, expectedLen) => {
    if (!Array.isArray(arr) || arr.length !== expectedLen) {
      throw new Error(`Invalid ${type} bet numbers`);
    }
    const nums = arr.map((n) => Number(n));
    const set = new Set(nums);
    if (set.size !== expectedLen || nums.some((n) => !Number.isInteger(n) || n < 0 || n > 36)) {
      throw new Error(`Invalid ${type} bet numbers`);
    }
    return nums.sort((a, b) => a - b);
  };

  switch (type) {
    case "straight": {
      const n = Number(rawBet.value);
      if (!Number.isInteger(n) || n < 0 || n > 36) {
        throw new Error("Invalid straight number");
      }
      return { type, value: n, numbers: [n], amount, multiplier: 36 };
    }
    case "split": {
      const numbers = parseUniqueNumbers(rawBet.numbers, 2);
      return { type, value: numbers.join("-"), numbers, amount, multiplier: 18 };
    }
    case "street": {
      const numbers = parseUniqueNumbers(rawBet.numbers, 3);
      return { type, value: numbers.join("-"), numbers, amount, multiplier: 12 };
    }
    case "corner": {
      const numbers = parseUniqueNumbers(rawBet.numbers, 4);
      return { type, value: numbers.join("-"), numbers, amount, multiplier: 9 };
    }
    case "sixline": {
      const numbers = parseUniqueNumbers(rawBet.numbers, 6);
      return { type, value: numbers.join("-"), numbers, amount, multiplier: 6 };
    }
    case "dozen": {
      const d = Number(rawBet.value);
      if (![1, 2, 3].includes(d)) throw new Error("Invalid dozen");
      const start = (d - 1) * 12 + 1;
      const numbers = Array.from({ length: 12 }, (_, i) => start + i);
      return { type, value: d, numbers, amount, multiplier: 3 };
    }
    case "column": {
      const col = Number(rawBet.value);
      if (![1, 2, 3].includes(col)) throw new Error("Invalid column");
      const numbers = [];
      for (let n = 1; n <= 36; n++) {
        const c = n % 3 === 0 ? 3 : n % 3;
        if (c === col) numbers.push(n);
      }
      return { type, value: col, numbers, amount, multiplier: 3 };
    }
    case "red": {
      return { type, value: "red", numbers: Array.from(RED_NUMBERS), amount, multiplier: 2 };
    }
    case "black": {
      const numbers = [];
      for (let n = 1; n <= 36; n++) if (!RED_NUMBERS.has(n)) numbers.push(n);
      return { type, value: "black", numbers, amount, multiplier: 2 };
    }
    case "even": {
      const numbers = [];
      for (let n = 2; n <= 36; n += 2) numbers.push(n);
      return { type, value: "even", numbers, amount, multiplier: 2 };
    }
    case "odd": {
      const numbers = [];
      for (let n = 1; n <= 35; n += 2) numbers.push(n);
      return { type, value: "odd", numbers, amount, multiplier: 2 };
    }
    case "low": {
      const numbers = Array.from({ length: 18 }, (_, i) => i + 1);
      return { type, value: "low", numbers, amount, multiplier: 2 };
    }
    case "high": {
      const numbers = Array.from({ length: 18 }, (_, i) => i + 19);
      return { type, value: "high", numbers, amount, multiplier: 2 };
    }
    default:
      throw new Error(`Unsupported bet type: ${type}`);
  }
}

function evaluateBets(validatedBets, winningNumber) {
  let totalBet = 0;
  let totalPayout = 0;
  const breakdown = validatedBets.map((bet) => {
    totalBet += bet.amount;
    const won = bet.numbers.includes(winningNumber);
    const payout = won ? bet.amount * bet.multiplier : 0;
    totalPayout += payout;
    return {
      type: bet.type,
      value: bet.value,
      amount: bet.amount,
      multiplier: bet.multiplier,
      won,
      payout,
    };
  });

  totalPayout = Math.min(MAX_PAYOUT, totalPayout);
  return { totalBet, totalPayout, breakdown };
}

async function spin(userId, rawBets, rawClientSeed, io) {
  if (!Array.isArray(rawBets) || rawBets.length === 0 || rawBets.length > MAX_BETS_PER_SPIN) {
    return { status: 400, message: "Invalid bets" };
  }

  let validatedBets;
  try {
    validatedBets = rawBets.map(validateBet);
  } catch (err) {
    return { status: 400, message: err.message };
  }

  const totalBet = validatedBets.reduce((sum, b) => sum + b.amount, 0);
  if (!Number.isInteger(totalBet) || totalBet < MIN_BET || totalBet > MAX_TOTAL_BET) {
    return { status: 400, message: "Invalid bet amount" };
  }

  // Block >81% table-coverage wash-betting (e.g. 35 straight bets to farm weeklyWinnings)
  const coveredNumbers = new Set();
  for (const b of validatedBets) {
    for (const n of b.numbers) coveredNumbers.add(n);
  }
  if (coveredNumbers.size > MAX_COVERED_NUMBERS) {
    return { status: 400, message: `Maximum ${MAX_COVERED_NUMBERS} numbers can be covered per spin` };
  }

  // European roulette has 2.70% edge (1/37) -> edge-weighted 2.7 XP per $1
  const player = await chargeUser(userId, totalBet, { xpMultiplier: 2.7 });
  if (!player) {
    return { status: 400, message: "Insufficient balance" };
  }

  trackMission(io, userId, "bet_total", totalBet);

  const clientSeed = sanitizeClientSeed(rawClientSeed);
  const serverSeed = crypto.randomBytes(32).toString("hex");
  const hash = fairnessHash(serverSeed);
  const winningNumber = deriveSpinNumber(serverSeed, clientSeed);
  const color = getColor(winningNumber);
  const wheelIndex = EUROPEAN_WHEEL.indexOf(winningNumber);

  const { totalPayout, breakdown } = evaluateBets(validatedBets, winningNumber);
  const netProfit = totalPayout - totalBet;

  let balanceAfter = player.walletBalance;
  if (totalPayout > 0) {
    const credited = await creditUser(userId, totalPayout, Math.max(0, netProfit));
    if (credited) {
      balanceAfter = credited.walletBalance;
      // Require strictly positive net profit so Red+Black 1.0x break-even hedging can't cheese slot_win
      if (totalPayout > totalBet && totalBet >= MIN_MISSION_BET) {
        trackMission(io, userId, "slot_win");
      }
      recordLiveWin(io, {
        username: credited.username,
        userId,
        game: "roulette",
        multiplier: totalPayout / totalBet,
        payout: totalPayout,
      });
    }
  }

  const userDataPayload = {
    walletBalance: balanceAfter,
    xp: player.xp,
    level: player.level,
  };

  if (io) {
    // Delayed emit matches the 3.8s roulette wheel deceleration animation
    setTimeout(() => {
      io.to(userId.toString()).emit("userDataUpdated", userDataPayload);
    }, 3900);
  }

  return {
    status: 200,
    winningNumber,
    color,
    wheelIndex,
    totalBet,
    totalPayout,
    netProfit,
    breakdown,
    provablyFair: {
      hash,
      serverSeed,
      clientSeed,
    },
    walletBalance: balanceAfter,
    xp: player.xp,
    level: player.level,
  };
}

module.exports = {
  EUROPEAN_WHEEL,
  RED_NUMBERS,
  MIN_BET,
  MAX_TOTAL_BET,
  MAX_PAYOUT,
  MAX_COVERED_NUMBERS,
  getColor,
  deriveSpinNumber,
  fairnessHash,
  validateBet,
  evaluateBets,
  spin,
};
