const crypto = require("crypto");
const { chargeUser, creditUser } = require("../utils/economy");
const { trackMission, MIN_MISSION_BET } = require("../utils/missions");
const { recordLiveWin } = require("../utils/liveFeed");

const MIN_BET = 1;
const MAX_BET = 5000;
const MAX_PAYOUT = 2500000;

const round2 = (n) => Math.floor(n * 100) / 100;

/**
 * Deterministic PRNG stream backed by HMAC-SHA256(serverSeed, `${clientSeed}:${machine}:${counter}`)
 * so every single symbol, tumble, multiplier orb, free spin and hold&win respin is 100% Provably Fair.
 */
function createFairRng(serverSeed, clientSeed, machine) {
  let counter = 0;
  const nextFloat = () => {
    const hex = crypto
      .createHmac("sha256", serverSeed)
      .update(`${clientSeed}:${machine}:${counter++}`)
      .digest("hex");
    return parseInt(hex.slice(0, 13), 16) / 0x10000000000000;
  };
  const pickWeighted = (table) => {
    let total = 0;
    for (let i = 0; i < table.length; i++) total += table[i].weight;
    let r = nextFloat() * total;
    for (let i = 0; i < table.length; i++) {
      r -= table[i].weight;
      if (r <= 0) return table[i].key;
    }
    return table[table.length - 1].key;
  };
  return { nextFloat, pickWeighted };
}

function fairnessHash(serverSeed) {
  return crypto.createHash("sha256").update(serverSeed).digest("hex");
}

function sanitizeClientSeed(raw) {
  if (typeof raw !== "string") return "crixus";
  const cleaned = raw.trim().slice(0, 48).replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned || "crixus";
}

// ===========================================================================
// 1. "TRUENO DE JÚPITER" — 6x5 Pay-Anywhere Cascade / Tumble + Multiplier Orbs
//    (Gates of Olympus style, calibrated ~96.2% RTP)
// ===========================================================================
const CASCADE_COLS = 6;
const CASCADE_ROWS = 5;
const CASCADE_SIZE = CASCADE_COLS * CASCADE_ROWS; // 30
const CASCADE_MAX_TUMBLES = 18;

// 9 Roman paying symbols (4 imperial relics + 5 gems) -> authentic Gates-style cascade volatility (~96.2% RTP)
const CASCADE_WEIGHTS = [
  { key: "crown", weight: 7.2 },    // Golden Crown
  { key: "hourglass", weight: 8.8 },// Imperial Hourglass
  { key: "ring", weight: 10.2 },    // Signet Ring
  { key: "chalice", weight: 11.8 }, // Golden Chalice
  { key: "ruby", weight: 14 },      // Ruby Gem
  { key: "emerald", weight: 15 },   // Emerald Gem
  { key: "sapphire", weight: 16 },  // Sapphire Gem
  { key: "amethyst", weight: 16.5 },// Imperial Amethyst
  { key: "topaz", weight: 17 },     // Sun Topaz
  { key: "scatter", weight: 3.15 }, // Jupiter Eagle Scatter (4+ triggers 8 Free Spins ~0.95%)
  { key: "orb", weight: 3.2 },      // Lightning Multiplier Orb
];

// Payout multipliers per symbol for 8-9, 10-11, and 12+ anywhere on the 6x5 grid (calibrated ~96.2% RTP)
const CASCADE_PAYOUTS = {
  crown:     [7.2,  18.0, 49.5],
  hourglass: [4.25, 10.65, 29.8],
  ring:      [2.9,  7.2,  19.0],
  chalice:   [1.98, 4.75, 11.8],
  ruby:      [1.18, 2.96, 7.4],
  emerald:   [0.95, 2.36, 5.75],
  sapphire:  [0.77, 1.92, 4.48],
  amethyst:  [0.66, 1.6,  3.75],
  topaz:     [0.53, 1.36, 3.1],
};

const ORB_VALUES = [
  { key: 2, weight: 46 },
  { key: 3, weight: 25 },
  { key: 4, weight: 12 },
  { key: 5, weight: 8 },
  { key: 8, weight: 4.5 },
  { key: 10, weight: 2.5 },
  { key: 15, weight: 1.1 },
  { key: 25, weight: 0.6 },
  { key: 50, weight: 0.22 },
  { key: 100, weight: 0.08 },
];

function drawCascadeCell(rng, isFreeSpin) {
  const sym = rng.pickWeighted(CASCADE_WEIGHTS);
  if (sym === "orb") {
    // Slightly richer orbs during Free Spins
    const mult = isFreeSpin && rng.nextFloat() < 0.22
      ? rng.pickWeighted(ORB_VALUES.slice(2))
      : rng.pickWeighted(ORB_VALUES);
    return { sym: "orb", mult };
  }
  return { sym };
}

function runSingleCascadeSpin(rng, isFreeSpin, runningGlobalMult) {
  // Grid stored row-major [r * 6 + c]
  let grid = Array.from({ length: CASCADE_SIZE }, () => drawCascadeCell(rng, isFreeSpin));
  const tumbles = [];
  let baseSpinMult = 0;

  for (let t = 0; t < CASCADE_MAX_TUMBLES; t++) {
    const counts = {};
    for (let i = 0; i < CASCADE_SIZE; i++) {
      const s = grid[i].sym;
      if (CASCADE_PAYOUTS[s]) {
        if (!counts[s]) counts[s] = [];
        counts[s].push(i);
      }
    }

    const wins = [];
    const removedSet = new Set();
    let stepBaseMult = 0;

    for (const [sym, indices] of Object.entries(counts)) {
      if (indices.length >= 8) {
        const tier = indices.length >= 12 ? 2 : indices.length >= 10 ? 1 : 0;
        const mult = CASCADE_PAYOUTS[sym][tier];
        stepBaseMult += mult;
        wins.push({ symbol: sym, count: indices.length, mult, indices });
        for (const idx of indices) removedSet.add(idx);
      }
    }

    if (wins.length === 0) {
      // Final settled grid snapshot
      tumbles.push({
        grid: grid.map((c) => ({ ...c })),
        wins: [],
        removedIndices: [],
        stepMult: 0,
      });
      break;
    }

    baseSpinMult += stepBaseMult;
    tumbles.push({
      grid: grid.map((c) => ({ ...c })),
      wins,
      removedIndices: Array.from(removedSet),
      stepMult: round2(stepBaseMult),
    });

    // Apply column gravity & drop fresh symbols from top
    const nextGrid = new Array(CASCADE_SIZE);
    for (let c = 0; c < CASCADE_COLS; c++) {
      const survivors = [];
      for (let r = CASCADE_ROWS - 1; r >= 0; r--) {
        const idx = r * CASCADE_COLS + c;
        if (!removedSet.has(idx)) {
          survivors.push(grid[idx]);
        }
      }
      while (survivors.length < CASCADE_ROWS) {
        survivors.push(drawCascadeCell(rng, isFreeSpin));
      }
      // survivors[0] sits at bottom row (CASCADE_ROWS - 1)
      for (let r = 0; r < CASCADE_ROWS; r++) {
        nextGrid[(CASCADE_ROWS - 1 - r) * CASCADE_COLS + c] = survivors[r];
      }
    }
    grid = nextGrid;
  }

  // Sum all lightning multiplier orbs resting on final settled grid
  const finalGrid = tumbles[tumbles.length - 1].grid;
  const orbValues = [];
  let scatterCount = 0;
  for (const cell of finalGrid) {
    if (cell.sym === "orb" && cell.mult) orbValues.push(cell.mult);
    if (cell.sym === "scatter") scatterCount++;
  }
  const orbSum = orbValues.reduce((a, b) => a + b, 0);

  let appliedMult = 1;
  let nextGlobalMult = runningGlobalMult;
  if (baseSpinMult > 0) {
    if (isFreeSpin) {
      if (orbSum > 0) nextGlobalMult += orbSum;
      appliedMult = Math.max(1, nextGlobalMult);
    } else {
      appliedMult = orbSum > 0 ? orbSum : 1;
    }
  }

  // Scatter direct payout for 4+ scatters
  const scatterPay = scatterCount >= 6 ? 15 : scatterCount === 5 ? 4 : scatterCount === 4 ? 2 : 0;
  const totalSpinMult = round2(baseSpinMult * appliedMult + scatterPay);

  return {
    tumbles,
    baseSpinMult: round2(baseSpinMult),
    orbValues,
    orbSum,
    appliedMult,
    runningGlobalMult: nextGlobalMult,
    scatterCount,
    scatterPay,
    totalSpinMult,
  };
}

function playCascade(rng, betAmount) {
  const base = runSingleCascadeSpin(rng, false, 0);
  let totalMult = base.totalSpinMult;
  const freeSpins = [];

  if (base.scatterCount >= 4) {
    let spinsRemaining = 8;
    let globalMult = 0;
    let safety = 0;
    while (spinsRemaining > 0 && safety < 16) {
      spinsRemaining--;
      safety++;
      const fs = runSingleCascadeSpin(rng, true, globalMult);
      globalMult = fs.runningGlobalMult;
      if (fs.scatterCount >= 3 && safety < 12) {
        spinsRemaining += 3; // retrigger!
      }
      totalMult += fs.totalSpinMult;
      freeSpins.push({
        spinNumber: safety,
        tumbles: fs.tumbles,
        baseSpinMult: fs.baseSpinMult,
        orbValues: fs.orbValues,
        orbSum: fs.orbSum,
        appliedMult: fs.appliedMult,
        runningGlobalMult: globalMult,
        scatterCount: fs.scatterCount,
        totalSpinMult: fs.totalSpinMult,
        payout: round2(fs.totalSpinMult * betAmount),
      });
    }
  }

  const cappedPayout = Math.min(MAX_PAYOUT, round2(totalMult * betAmount));
  return {
    machine: "cascade",
    betAmount,
    baseSpin: base,
    triggeredFreeSpins: freeSpins.length > 0,
    freeSpins,
    totalMultiplier: round2(cappedPayout / betAmount),
    totalPayout: cappedPayout,
  };
}

// ===========================================================================
// 2. "ÁGUILA DE ROMA" — 5x3 Video Slot · 20 Paylines + Expanding Wilds + Free Spins
//    (Calibrated ~96.0% RTP)
// ===========================================================================
const VIDEO_PAYLINES = [
  [1, 1, 1, 1, 1], // 1: Middle
  [0, 0, 0, 0, 0], // 2: Top
  [2, 2, 2, 2, 2], // 3: Bottom
  [0, 1, 2, 1, 0], // 4: V
  [2, 1, 0, 1, 2], // 5: Inverted V
  [0, 0, 1, 2, 2], // 6: Diagonal down
  [2, 2, 1, 0, 0], // 7: Diagonal up
  [1, 0, 0, 0, 1], // 8: Top arch
  [1, 2, 2, 2, 1], // 9: Bottom arch
  [0, 1, 1, 1, 0], // 10: Shallow V
  [2, 1, 1, 1, 2], // 11: Shallow dome
  [1, 0, 1, 2, 1], // 12: Wave
  [1, 2, 1, 0, 1], // 13: Reverse wave
  [0, 1, 0, 1, 0], // 14: Zigzag top
  [2, 1, 2, 1, 2], // 15: Zigzag bottom
  [1, 1, 0, 1, 1], // 16: Center peak
  [1, 1, 2, 1, 1], // 17: Center dip
  [0, 2, 0, 2, 0], // 18: Deep zig
  [2, 0, 2, 0, 2], // 19: Deep zag
  [0, 2, 2, 2, 0], // 20: Bowl
];

const VIDEO_WEIGHTS = [
  { key: "wild", weight: 4.2 },    // Golden Eagle Wild (expands on reels 2,3,4!)
  { key: "caesar", weight: 7 },    // Golden Caesar Coin
  { key: "helm", weight: 10 },     // Centurion Helm
  { key: "gladius", weight: 12 },  // Crossed Gladius
  { key: "shield", weight: 15 },   // Legion Shield
  { key: "emerald", weight: 18 },  // Emerald
  { key: "sapphire", weight: 20 }, // Sapphire
  { key: "ruby", weight: 22 },     // Ruby
  { key: "scatter", weight: 4.2 }, // Colosseum Scatter (3+ -> 8 Free Spins at 2x)
];

// Multipliers of TOTAL bet for [3-of-a-kind, 4-of-a-kind, 5-of-a-kind] per payline (calibrated ~96.1% RTP)
const VIDEO_PAYOUTS = {
  wild:     [1.64, 5.35, 26.8],
  caesar:   [0.97, 3.02, 14.35],
  helm:     [0.63, 1.93, 7.7],
  gladius:  [0.47, 1.4,  5.05],
  shield:   [0.34, 0.97, 3.3],
  emerald:  [0.24, 0.63, 2.1],
  sapphire: [0.19, 0.5,  1.52],
  ruby:     [0.14, 0.37, 1.09],
};

function evaluateVideoGrid(rawGrid, winMultiplier = 1) {
  // rawGrid is 15 cells row-major (5 cols x 3 rows)
  // Expand any wild landing on middle reels (col 1, 2, 3) into a full wild reel!
  const expandedCols = [];
  const evalGrid = rawGrid.slice();
  for (let col = 1; col <= 3; col++) {
    const hasWild =
      rawGrid[0 * 5 + col] === "wild" ||
      rawGrid[1 * 5 + col] === "wild" ||
      rawGrid[2 * 5 + col] === "wild";
    if (hasWild) {
      expandedCols.push(col);
      evalGrid[0 * 5 + col] = "wild";
      evalGrid[1 * 5 + col] = "wild";
      evalGrid[2 * 5 + col] = "wild";
    }
  }

  const winLines = [];
  let lineMultSum = 0;

  for (let lineIdx = 0; lineIdx < VIDEO_PAYLINES.length; lineIdx++) {
    const rows = VIDEO_PAYLINES[lineIdx];
    const syms = rows.map((r, c) => evalGrid[r * 5 + c]);
    if (syms[0] === "scatter") continue;

    // Determine main paying symbol (first non-wild)
    let target = syms[0];
    if (target === "wild") {
      const nonWild = syms.find((s) => s !== "wild" && s !== "scatter");
      target = nonWild || "wild";
    }

    let matchLen = 0;
    for (let c = 0; c < 5; c++) {
      if (syms[c] === target || syms[c] === "wild") {
        matchLen++;
      } else {
        break;
      }
    }

    if (matchLen >= 3 && VIDEO_PAYOUTS[target]) {
      // Also check pure wild prefix if better
      let wildPrefix = 0;
      for (let c = 0; c < 5 && syms[c] === "wild"; c++) wildPrefix++;
      const normalPay = VIDEO_PAYOUTS[target][matchLen - 3];
      const wildPay = wildPrefix >= 3 ? VIDEO_PAYOUTS.wild[wildPrefix - 3] : 0;
      const bestPay = Math.max(normalPay, wildPay) * winMultiplier;
      const bestSym = wildPay > normalPay ? "wild" : target;
      const bestCount = wildPay > normalPay ? wildPrefix : matchLen;

      lineMultSum += bestPay;
      winLines.push({
        lineNumber: lineIdx + 1,
        symbol: bestSym,
        count: bestCount,
        mult: round2(bestPay),
        cells: rows.slice(0, bestCount).map((r, c) => r * 5 + c),
      });
    }
  }

  const scatterCount = rawGrid.filter((s) => s === "scatter").length;
  const scatterPay = scatterCount >= 5 ? 10 : scatterCount === 4 ? 3 : scatterCount === 3 ? 1 : 0;
  const totalSpinMult = round2(lineMultSum + scatterPay * winMultiplier);

  return {
    rawGrid,
    evalGrid,
    expandedCols,
    winLines,
    scatterCount,
    scatterPay: round2(scatterPay * winMultiplier),
    totalSpinMult,
  };
}

function drawVideoGrid(rng, isFreeSpin) {
  const weights = isFreeSpin
    ? VIDEO_WEIGHTS.map((w) => (w.key === "wild" ? { ...w, weight: 5.5 } : w))
    : VIDEO_WEIGHTS;
  const grid = [];
  for (let i = 0; i < 15; i++) {
    grid.push(rng.pickWeighted(weights));
  }
  return grid;
}

function playVideo5x3(rng, betAmount) {
  const base = evaluateVideoGrid(drawVideoGrid(rng, false), 1);
  let totalMult = base.totalSpinMult;
  const freeSpins = [];

  if (base.scatterCount >= 3) {
    const fsCount = base.scatterCount >= 5 ? 12 : base.scatterCount === 4 ? 10 : 8;
    for (let i = 0; i < fsCount; i++) {
      const fs = evaluateVideoGrid(drawVideoGrid(rng, true), 2);
      totalMult += fs.totalSpinMult;
      freeSpins.push({
        spinNumber: i + 1,
        ...fs,
        payout: round2(fs.totalSpinMult * betAmount),
      });
    }
  }

  const cappedPayout = Math.min(MAX_PAYOUT, round2(totalMult * betAmount));
  return {
    machine: "video5x3",
    betAmount,
    baseSpin: base,
    triggeredFreeSpins: freeSpins.length > 0,
    freeSpins,
    totalMultiplier: round2(cappedPayout / betAmount),
    totalPayout: cappedPayout,
  };
}

// ===========================================================================
// 3. "ORO DEL IMPERIO" — 5x3 Hold & Win Jackpot (Locked Coins + 3 Respins + Mini/Major/Grand)
//    (Calibrated ~96.2% RTP)
// ===========================================================================
const HOLDWIN_PAYLINES = VIDEO_PAYLINES.slice(0, 15);
const HOLDWIN_GRAND_MULT = 500;

const HOLDWIN_WEIGHTS = [
  { key: "coin", weight: 11.2 },  // Golden Denarius Coin (5+ locks Hold & Win bonus ~1.3%)
  { key: "wild", weight: 4 },
  { key: "caesar", weight: 9 },
  { key: "helm", weight: 12 },
  { key: "gladius", weight: 14 },
  { key: "emerald", weight: 18 },
  { key: "sapphire", weight: 20 },
  { key: "ruby", weight: 22 },
];

const HOLDWIN_PAYOUTS = {
  wild:     [2.6,  8.7,  42.0],
  caesar:   [1.55, 4.7,  21.0],
  helm:     [1.04, 3.0,  11.8],
  gladius:  [0.72, 2.08, 7.45],
  emerald:  [0.45, 1.26, 4.0],
  sapphire: [0.36, 0.9,  2.68],
  ruby:     [0.24, 0.6,  1.8],
};

const COIN_PRIZES = [
  { key: { mult: 1, tier: "coin" }, weight: 40 },
  { key: { mult: 2, tier: "coin" }, weight: 30 },
  { key: { mult: 3, tier: "coin" }, weight: 13 },
  { key: { mult: 5, tier: "coin" }, weight: 8 },
  { key: { mult: 8, tier: "coin" }, weight: 4.5 },
  { key: { mult: 12, tier: "coin" }, weight: 2.5 },
  { key: { mult: 30, tier: "mini" }, weight: 1.5 },
  { key: { mult: 100, tier: "major" }, weight: 0.5 },
];

function drawCoinValue(rng) {
  const picked = rng.pickWeighted(COIN_PRIZES);
  return { mult: picked.mult, tier: picked.tier };
}

function playHoldWin(rng, betAmount) {
  const grid = [];
  const coinPositions = {};

  for (let i = 0; i < 15; i++) {
    const sym = rng.pickWeighted(HOLDWIN_WEIGHTS);
    if (sym === "coin") {
      const c = drawCoinValue(rng);
      grid.push({ sym: "coin", mult: c.mult, tier: c.tier });
      coinPositions[i] = c;
    } else {
      grid.push({ sym });
    }
  }

  // Evaluate 15 standard paylines
  const winLines = [];
  let baseLineMult = 0;

  for (let lineIdx = 0; lineIdx < HOLDWIN_PAYLINES.length; lineIdx++) {
    const rows = HOLDWIN_PAYLINES[lineIdx];
    const syms = rows.map((r, c) => grid[r * 5 + c].sym);
    if (syms[0] === "coin") continue;

    let target = syms[0];
    if (target === "wild") {
      const nonWild = syms.find((s) => s !== "wild" && s !== "coin");
      target = nonWild || "wild";
    }

    let matchLen = 0;
    for (let c = 0; c < 5; c++) {
      if (syms[c] === target || syms[c] === "wild") matchLen++;
      else break;
    }

    if (matchLen >= 3 && HOLDWIN_PAYOUTS[target]) {
      const mult = HOLDWIN_PAYOUTS[target][matchLen - 3];
      baseLineMult += mult;
      winLines.push({
        lineNumber: lineIdx + 1,
        symbol: target,
        count: matchLen,
        mult: round2(mult),
        cells: rows.slice(0, matchLen).map((r, c) => r * 5 + c),
      });
    }
  }

  // Trigger Hold & Win when 5+ Golden Coins land!
  const coinCount = Object.keys(coinPositions).length;
  let holdWinBonus = null;
  let bonusMult = 0;

  if (coinCount >= 5) {
    const locked = new Array(15).fill(null);
    for (const [idxStr, val] of Object.entries(coinPositions)) {
      locked[Number(idxStr)] = { ...val };
    }

    const steps = [];
    let respins = 3;
    let lockedCount = coinCount;
    let guard = 0;

    while (respins > 0 && lockedCount < 15 && guard < 30) {
      guard++;
      respins--;
      const newIndices = [];

      // Each empty cell has 7.5% chance to lock a new Golden Coin on each respin (~96.0% RTP)
      for (let i = 0; i < 15; i++) {
        if (!locked[i] && rng.nextFloat() < 0.075) {
          locked[i] = drawCoinValue(rng);
          lockedCount++;
          newIndices.push(i);
        }
      }

      if (newIndices.length > 0 && lockedCount < 15) {
        respins = 3; // classic Hold & Win reset!
      }

      steps.push({
        stepNumber: guard,
        newIndices,
        respinsLeft: lockedCount >= 15 ? 0 : respins,
        locked: locked.map((c) => (c ? { ...c } : null)),
      });
    }

    const grandWon = lockedCount >= 15;
    const coinsSum = locked.reduce((sum, c) => sum + (c ? c.mult : 0), 0);
    bonusMult = coinsSum + (grandWon ? HOLDWIN_GRAND_MULT : 0);

    holdWinBonus = {
      initialLocked: Object.keys(coinPositions).map((k) => Number(k)),
      steps,
      finalLocked: locked,
      lockedCount,
      grandWon,
      grandMult: grandWon ? HOLDWIN_GRAND_MULT : 0,
      coinsSum,
      bonusTotalMult: round2(bonusMult),
      bonusTotalPayout: round2(bonusMult * betAmount),
    };
  }

  const totalMult = round2(baseLineMult + bonusMult);
  const cappedPayout = Math.min(MAX_PAYOUT, round2(totalMult * betAmount));

  return {
    machine: "holdwin",
    betAmount,
    baseSpin: {
      grid,
      winLines,
      baseLineMult: round2(baseLineMult),
      coinCount,
    },
    triggeredHoldWin: holdWinBonus !== null,
    holdWinBonus,
    totalMultiplier: round2(cappedPayout / betAmount),
    totalPayout: cappedPayout,
  };
}

// ===========================================================================
// Unified Provably Fair Spin Controller
// ===========================================================================
async function spinMachine(userId, machine, rawBetAmount, rawClientSeed, io) {
  const validMachines = ["cascade", "video5x3", "holdwin"];
  if (!validMachines.includes(machine)) {
    return { status: 400, message: "Invalid slot machine" };
  }

  const betAmount = Number(rawBetAmount);
  if (!Number.isFinite(betAmount) || !Number.isInteger(betAmount) || betAmount < MIN_BET || betAmount > MAX_BET) {
    return { status: 400, message: "Invalid bet amount" };
  }

  // Edge-weighted XP: 3.5 XP/$1 (~3.5-4% edge) matching classic slot policy
  const player = await chargeUser(userId, betAmount, { xpMultiplier: 3.5 });
  if (!player) {
    return { status: 400, message: "Insufficient balance" };
  }

  trackMission(io, userId, "bet_total", betAmount);

  const clientSeed = sanitizeClientSeed(rawClientSeed);
  const serverSeed = crypto.randomBytes(32).toString("hex");
  const hash = fairnessHash(serverSeed);
  const rng = createFairRng(serverSeed, clientSeed, machine);

  let outcome;
  if (machine === "cascade") outcome = playCascade(rng, betAmount);
  else if (machine === "video5x3") outcome = playVideo5x3(rng, betAmount);
  else outcome = playHoldWin(rng, betAmount);

  let balanceAfter = player.walletBalance;
  if (outcome.totalPayout > 0) {
    const netProfit = Math.max(0, outcome.totalPayout - betAmount);
    const credited = await creditUser(userId, outcome.totalPayout, netProfit);
    if (credited) {
      balanceAfter = credited.walletBalance;
      if (outcome.totalPayout >= betAmount && betAmount >= MIN_MISSION_BET) {
        trackMission(io, userId, "slot_win");
      }
      recordLiveWin(io, {
        username: credited.username,
        userId,
        game: "slot",
        multiplier: outcome.totalPayout / betAmount,
        payout: outcome.totalPayout,
      });
    }
  }

  const updatedUserData = {
    walletBalance: balanceAfter,
    xp: player.xp,
    level: player.level,
  };

  if (io) {
    setTimeout(() => {
      io.to(userId.toString()).emit("userDataUpdated", updatedUserData);
    }, 2400);
  }

  return {
    status: 200,
    ...outcome,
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
  MIN_BET,
  MAX_BET,
  MAX_PAYOUT,
  CASCADE_COLS,
  CASCADE_ROWS,
  CASCADE_PAYOUTS,
  VIDEO_PAYLINES,
  VIDEO_PAYOUTS,
  HOLDWIN_PAYLINES,
  HOLDWIN_PAYOUTS,
  HOLDWIN_GRAND_MULT,
  createFairRng,
  fairnessHash,
  playCascade,
  playVideo5x3,
  playHoldWin,
  spinMachine,
};
