const crypto = require("crypto");
const mongoose = require("mongoose");
const User = require("../models/User");
const PokerSession = require("../models/PokerSession");
const { chargeUser, creditUser, awardUserXp } = require("../utils/economy");
const { trackMission } = require("../utils/missions");
const { recordLiveWin } = require("../utils/liveFeed");
const { safeSocketHandler } = require("../middleware/security");
const { publicAvatarUrl } = require("../utils/avatar");
const {
  createDeck,
  evaluateBestHand,
  evaluatePreFlopStrength,
  computeSidePots,
} = require("./pokerHandEvaluator");

const MAX_SEATS = 6;
const HUMAN_TURN_MS = 22000;
const SHOWDOWN_PAUSE_MS = 5200;
const NEXT_HAND_DELAY_MS = 1800;
const DISCONNECT_GRACE_MS = 30000;
const MIN_PVP_OR_HIGH_STAKE_LEVEL = 5;

const TABLE_PRESETS = {
  bronze: {
    id: "bronze",
    nameEs: "Arena Bronce",
    nameEn: "Bronze Arena",
    smallBlind: 5,
    bigBlind: 10,
    minBuyIn: 200,
    maxBuyIn: 2000,
    defaultBuyIn: 500,
  },
  gold: {
    id: "gold",
    nameEs: "Arena Imperial",
    nameEn: "Imperial Arena",
    smallBlind: 25,
    bigBlind: 50,
    minBuyIn: 1000,
    maxBuyIn: 10000,
    defaultBuyIn: 2500,
  },
  emperor: {
    id: "emperor",
    nameEs: "Arena Emperador",
    nameEn: "Emperor Arena",
    smallBlind: 100,
    bigBlind: 200,
    minBuyIn: 4000,
    maxBuyIn: 40000,
    defaultBuyIn: 10000,
  },
};

const GLADIATOR_BOTS = [
  { id: "bot-spartacus", name: "Spartacus", style: "aggressive", agg: 0.72, tight: 0.44, avatar: "/images/road/gladiator.webp", level: 42 },
  { id: "bot-aurelius", name: "M. Aurelius", style: "tight", agg: 0.58, tight: 0.58, avatar: "/images/logo-crixus-v2.webp", level: 68 },
  { id: "bot-livia", name: "Livia", style: "balanced", agg: 0.64, tight: 0.50, avatar: "/images/logo-emblem.webp", level: 35 },
  { id: "bot-cassius", name: "Cassius", style: "loose", agg: 0.68, tight: 0.38, avatar: "/images/slot/hakkero.webp", level: 29 },
  { id: "bot-vespasius", name: "Vespasius", style: "tight", agg: 0.52, tight: 0.60, avatar: "/images/slot/wild.webp", level: 55 },
];

function isDbConnected() {
  return mongoose.connection && mongoose.connection.readyState === 1;
}

function shuffleDeckFair(serverSeed, handNumber) {
  const deck = createDeck();
  for (let i = deck.length - 1; i > 0; i--) {
    const hex = crypto
      .createHmac("sha256", serverSeed)
      .update(`poker:hand:${handNumber}:shuffle:${i}`)
      .digest("hex");
    const j = parseInt(hex.slice(0, 8), 16) % (i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

function fairnessHash(serverSeed) {
  return crypto.createHash("sha256").update(serverSeed).digest("hex");
}

function hasFlushOrStraightDraw(hole, board) {
  const all = [...hole, ...board];
  if (all.length < 5 || board.length >= 5) return { flushDraw: false, straightDraw: false };
  const suitCounts = {};
  for (const c of all) suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
  const flushDraw = Object.values(suitCounts).some((n) => n === 4);

  const uniqueRanks = Array.from(new Set(all.map((c) => c.rank))).sort((a, b) => a - b);
  if (uniqueRanks.includes(14)) uniqueRanks.unshift(1);
  let straightDraw = false;
  for (let i = 0; i <= uniqueRanks.length - 4; i++) {
    if (uniqueRanks[i + 3] - uniqueRanks[i] <= 4) {
      straightDraw = true;
      break;
    }
  }
  return { flushDraw, straightDraw };
}

/**
 * Pure rake policy helper (unit-testable):
 * - Post-flop contested pots: 3% (cap 3 BB) pure PvP; 5% (cap 6 BB) when bots are in the hand.
 * - Pre-flop pots > 6 BB (even won by fold): 1.5% (cap 3 BB) pure PvP; 3% (cap 5 BB) with bots.
 * Prevents 0%-rake alt chip-dumping, free weeklyWinnings ping-pong, and pre-flop bot stealing.
 */
function computeHandRakePolicy(table, wonByFold, hasBotInHand) {
  const sawFlop = table.communityCards.length >= 3;
  if (!wonByFold && sawFlop) {
    return hasBotInHand
      ? { rate: 0.05, cap: table.bigBlind * 6 }
      : { rate: 0.03, cap: table.bigBlind * 3 };
  }
  if (table.pot > table.bigBlind * 6) {
    return hasBotInHand
      ? { rate: 0.03, cap: table.bigBlind * 5 }
      : { rate: 0.015, cap: table.bigBlind * 3 };
  }
  return { rate: 0, cap: 0 };
}

/**
 * Upgraded MDF & board-texture-aware decision engine for Gladiator Bots (unit-testable).
 * Resists overbet bullying, loose blind steals, and predictable TAG/shove exploits.
 */
function decideBotAction(seat, table) {
  const toCall = Math.max(0, table.currentBet - seat.roundBet);
  const canCheck = toCall === 0;
  const pot = Math.max(table.bigBlind, table.pot);
  const potOdds = toCall > 0 ? toCall / (pot + toCall) : 0;
  const rng = Math.random();
  const isPreFlop = table.communityCards.length < 3;
  const botMeta = seat.botMeta || { agg: 0.6, tight: 0.5 };

  let strength = 0.35;
  let isTopPairOrBetter = false;
  let isOverpair = false;

  if (isPreFlop) {
    strength = evaluatePreFlopStrength(seat.holeCards[0], seat.holeCards[1]);
  } else {
    const evalHand = evaluateBestHand([...seat.holeCards, ...table.communityCards]);
    if (evalHand) {
      const boardRanks = table.communityCards.map((c) => c.rank).sort((a, b) => b - a);
      const topBoard = boardRanks[0] || 10;
      const secondBoard = boardRanks[1] || 7;
      const holeHigh = Math.max(seat.holeCards[0].rank, seat.holeCards[1].rank);
      const holeLow = Math.min(seat.holeCards[0].rank, seat.holeCards[1].rank);
      const pocketPair = holeHigh === holeLow;

      if (evalHand.category === 0) {
        strength = 0.16 + (holeHigh / 14) * 0.1;
      } else if (evalHand.category === 1) {
        const pairRank = evalHand.tiebreakers[0] || 7;
        const kicker = evalHand.tiebreakers[1] || 7;
        if (pocketPair && pairRank > topBoard) {
          isOverpair = true;
          isTopPairOrBetter = true;
          strength = 0.74 + (pairRank / 14) * 0.06;
        } else if (pairRank >= topBoard) {
          isTopPairOrBetter = true;
          strength = 0.65 + (kicker / 14) * 0.08;
        } else if (pairRank >= secondBoard) {
          strength = 0.54 + (kicker / 14) * 0.05;
        } else {
          strength = 0.43 + (kicker / 14) * 0.04;
        }
      } else if (evalHand.category === 2) {
        isTopPairOrBetter = true;
        strength = 0.82 + ((evalHand.tiebreakers[0] || 10) / 14) * 0.05;
      } else {
        isTopPairOrBetter = true;
        const catBase = [0.16, 0.46, 0.82, 0.89, 0.92, 0.94, 0.97, 0.99, 0.995, 1.0][evalHand.category] || 0.9;
        strength = Math.min(0.998, catBase + ((evalHand.tiebreakers[0] || 8) / 14) * 0.03);
      }

      if (evalHand.category <= 1) {
        const { flushDraw, straightDraw } = hasFlushOrStraightDraw(seat.holeCards, table.communityCards);
        if (flushDraw && straightDraw) {
          strength = Math.max(strength, 0.67);
          isTopPairOrBetter = true;
        } else if (flushDraw || straightDraw) {
          strength = Math.max(strength, 0.57);
        }
      }
    }
  }

  // Tighter noise band so bots don't spew or over-fold randomly
  const effective = strength + (rng - 0.5) * 0.1 + (0.5 - botMeta.tight) * 0.08;

  // --- CHECKED TO (first to act or checked around) ---
  if (canCheck) {
    // Slow-play / check-raise trap 24% of the time with post-flop monsters to punish aggressive humans
    if (!isPreFlop && effective >= 0.84 && rng < 0.24) {
      return { action: "check" };
    }
    const betThreshold = isPreFlop ? 0.54 : 0.62;
    if (effective > betThreshold || (effective > 0.39 && rng < botMeta.agg * 0.26)) {
      const sizingMult = isPreFlop ? 2.5 + rng * 1.2 : 0.5 + rng * 0.35;
      const rawTarget = isPreFlop
        ? table.bigBlind * sizingMult
        : pot * sizingMult;
      const targetRaise = Math.min(
        seat.roundBet + seat.chips,
        Math.max(
          table.currentBet + table.minRaise,
          Math.round(rawTarget / table.smallBlind) * table.smallBlind
        )
      );
      if (targetRaise > table.currentBet && targetRaise >= table.currentBet + table.minRaise) {
        return { action: "raise", amount: targetRaise };
      }
    }
    return { action: "check" };
  }

  // --- FACING A BET OR RAISE ---
  const isHugeOverbet = isPreFlop
    ? toCall >= table.bigBlind * 6 || toCall >= pot * 1.35
    : toCall >= pot * 1.1;

  // 1. Value 3-bet / check-raise with strong hands + balanced 3-bet bluffs pre-flop
  const raiseThresh = isPreFlop ? 0.69 : 0.78;
  const shouldBluff3Bet = isPreFlop && !isHugeOverbet && toCall <= table.bigBlind * 4 && effective >= 0.44 && rng < 0.13;
  if ((effective >= raiseThresh && rng < 0.72) || shouldBluff3Bet) {
    if (seat.chips > toCall + table.minRaise) {
      const raiseSize = Math.min(
        seat.roundBet + seat.chips,
        Math.max(
          table.currentBet + table.minRaise,
          table.currentBet + Math.round((pot * (0.65 + rng * 0.55)) / table.smallBlind) * table.smallBlind
        )
      );
      return { action: "raise", amount: raiseSize };
    }
    // Jam when committed with strong hands
    if (effective >= raiseThresh) {
      return { action: "call" };
    }
  }

  // 2. MDF Anti-Overbet Defense: do NOT auto-fold Top Pair / Overpairs / strong broadways to polarized overbets!
  if (isHugeOverbet) {
    if (isPreFlop) {
      // Snap-call strong pairs (77+), AJ+, KQ+ and balanced suited aces against pre-flop overbets/shoves
      if (strength >= 0.56 || (strength >= 0.49 && rng < 0.42)) {
        return { action: "call" };
      }
      return { action: "fold" };
    }
    // Post-flop facing >1.1x pot overbet: defend Top Pair+, Overpairs, Two Pair+, and strong combo draws
    if (isTopPairOrBetter || isOverpair || effective >= 0.60) {
      return { action: "call" };
    }
    if (effective >= 0.53 && rng < 0.35) {
      return { action: "call" };
    }
    return { action: "fold" };
  }

  // 3. Standard bet sizing: disciplined pot-odds defense
  const callThreshold = isPreFlop
    ? Math.min(0.56, potOdds * 0.72 + 0.17)
    : Math.min(0.60, potOdds * 0.76 + 0.18);

  if (effective >= callThreshold) {
    return { action: "call" };
  }

  // Cheap blind defense (<= 1 BB)
  if (toCall <= table.bigBlind && effective > 0.27 && rng < 0.42) {
    return { action: "call" };
  }

  return { action: "fold" };
}

/**
 * Live 6-Max No-Limit Texas Hold'em Arena + Upgraded Gladiator Bots + MongoDB Escrow.
 */
function pokerHoldemGame(io, options = {}) {
  const humanTurnMs = options.humanTurnMs || HUMAN_TURN_MS;
  const showdownPauseMs = options.showdownPauseMs || SHOWDOWN_PAUSE_MS;
  const nextHandDelayMs = options.nextHandDelayMs || NEXT_HAND_DELAY_MS;

  // Map<userId, tableId> so a human can only sit at one table at a time
  const userSeatedTable = new Map();
  // Synchronous guard against concurrent sit/stand/rebuy DB races
  const pendingUserOps = new Set();

  const tables = new Map();

  function createTable(preset) {
    return {
      ...preset,
      seats: Array(MAX_SEATS).fill(null),
      desiredBots: 3, // default 3 Gladiator Bots so solo players get an instant 4-max table
      handNumber: 0,
      phase: "waiting", // "waiting" | "preflop" | "flop" | "turn" | "river" | "showdown"
      dealerSeat: -1,
      sbSeat: -1,
      bbSeat: -1,
      activeSeat: -1,
      turnEndsAt: 0,
      pot: 0,
      currentBet: 0,
      minRaise: preset.bigBlind,
      communityCards: [],
      deck: [],
      serverSeed: null,
      handHash: null,
      lastWinners: [],
      lastReveal: null,
      recentLog: [],
      turnTimer: null,
      phaseTimer: null,
    };
  }

  for (const preset of Object.values(TABLE_PRESETS)) {
    tables.set(preset.id, createTable(preset));
  }

  async function upsertPokerSession(userId, tableId, chips, totalBoughtIn) {
    if (!isDbConnected()) return;
    try {
      await PokerSession.findOneAndUpdate(
        { userId },
        {
          $set: {
            tableId,
            chips: Math.max(0, Math.floor(chips)),
            totalBoughtIn: Math.max(0, Math.floor(totalBoughtIn)),
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      );
    } catch (err) {
      console.error("[poker] upsertPokerSession error:", err.message);
    }
  }

  async function clearPokerSession(userId) {
    if (!isDbConnected()) return;
    try {
      await PokerSession.deleteOne({ userId });
    } catch (err) {
      console.error("[poker] clearPokerSession error:", err.message);
    }
  }

  function persistHumanSessions(table) {
    if (!isDbConnected()) return;
    for (const s of table.seats) {
      if (!s || s.isBot) continue;
      upsertPokerSession(s.userId, table.id, s.chips, s.totalBoughtIn).catch(() => {});
    }
  }

  async function recoverOrphanSessions() {
    if (!isDbConnected()) return 0;
    let recovered = 0;
    try {
      const sessions = await PokerSession.find({}).lean();
      for (const sess of sessions) {
        const deleted = await PokerSession.findOneAndDelete({ _id: sess._id });
        if (!deleted) continue;
        const refund = Math.max(0, Math.floor(deleted.chips || 0));
        if (refund > 0) {
          await creditUser(deleted.userId, refund, 0);
          recovered++;
        }
      }
      if (recovered > 0) {
        console.log(`[poker] Recovered ${recovered} orphaned table stack(s) to player wallets.`);
      }
    } catch (err) {
      console.error("[poker] recoverOrphanSessions error:", err.message);
    }
    return recovered;
  }

  async function gracefulShutdown() {
    for (const table of tables.values()) {
      clearTimers(table);
      for (let i = 0; i < MAX_SEATS; i++) {
        const s = table.seats[i];
        if (s && !s.isBot) {
          await cashOutSeat(table, i, "server_restart");
        }
      }
    }
  }

  function pushLog(table, textEs, textEn) {
    table.recentLog.unshift({ id: Date.now() + Math.random(), es: textEs, en: textEn });
    if (table.recentLog.length > 8) table.recentLog.length = 8;
  }

  function clearTimers(table) {
    if (table.turnTimer) {
      clearTimeout(table.turnTimer);
      table.turnTimer = null;
    }
    if (table.phaseTimer) {
      clearTimeout(table.phaseTimer);
      table.phaseTimer = null;
    }
  }

  function getOccupiedIndices(table, predicate = () => true) {
    const out = [];
    for (let i = 0; i < MAX_SEATS; i++) {
      if (table.seats[i] && predicate(table.seats[i], i)) out.push(i);
    }
    return out;
  }

  function nextOccupiedFrom(table, startSeat, predicate = () => true) {
    for (let offset = 1; offset <= MAX_SEATS; offset++) {
      const idx = (startSeat + offset + MAX_SEATS) % MAX_SEATS;
      const seat = table.seats[idx];
      if (seat && predicate(seat, idx)) return idx;
    }
    return -1;
  }

  function buildPublicTableState(table) {
    const isShowdown = table.phase === "showdown";
    return {
      tableId: table.id,
      nameEs: table.nameEs,
      nameEn: table.nameEn,
      smallBlind: table.smallBlind,
      bigBlind: table.bigBlind,
      minBuyIn: table.minBuyIn,
      maxBuyIn: table.maxBuyIn,
      defaultBuyIn: table.defaultBuyIn,
      desiredBots: table.desiredBots,
      handNumber: table.handNumber,
      phase: table.phase,
      dealerSeat: table.dealerSeat,
      sbSeat: table.sbSeat,
      bbSeat: table.bbSeat,
      activeSeat: table.activeSeat,
      turnEndsAt: table.turnEndsAt,
      pot: table.pot,
      currentBet: table.currentBet,
      minRaise: table.minRaise,
      communityCards: table.communityCards,
      handHash: table.handHash,
      lastWinners: table.lastWinners,
      lastReveal: isShowdown ? table.lastReveal : null,
      recentLog: table.recentLog,
      seats: table.seats.map((s, idx) => {
        if (!s) return null;
        const showCards = isShowdown && s.inHand && !s.folded && s.holeCards.length === 2;
        return {
          seatIndex: idx,
          userId: s.userId,
          username: s.username,
          profilePicture: s.profilePicture,
          level: s.level,
          isBot: s.isBot,
          botStyle: s.botMeta?.style || null,
          chips: s.chips,
          inHand: s.inHand,
          folded: s.folded,
          allIn: s.allIn,
          roundBet: s.roundBet,
          lastAction: s.lastAction,
          pendingStand: s.pendingStand,
          hasCards: s.inHand && !s.folded && s.holeCards.length === 2,
          shownCards: showCards ? s.holeCards : null,
          handLabelEs: showCards && s.evaluatedHand ? s.evaluatedHand.nameEs : null,
          handLabelEn: showCards && s.evaluatedHand ? s.evaluatedHand.nameEn : null,
        };
      }),
    };
  }

  function buildLobbySummary() {
    return Array.from(tables.values()).map((t) => {
      const humans = t.seats.filter((s) => s && !s.isBot).length;
      const bots = t.seats.filter((s) => s && s.isBot).length;
      return {
        tableId: t.id,
        nameEs: t.nameEs,
        nameEn: t.nameEn,
        smallBlind: t.smallBlind,
        bigBlind: t.bigBlind,
        minBuyIn: t.minBuyIn,
        maxBuyIn: t.maxBuyIn,
        defaultBuyIn: t.defaultBuyIn,
        humans,
        bots,
        totalSeated: humans + bots,
        maxSeats: MAX_SEATS,
        phase: t.phase,
      };
    });
  }

  function broadcastTable(table) {
    io.to(`poker:${table.id}`).emit("poker:state", buildPublicTableState(table));
  }

  function sendPrivateHoleCards(table, specificUserId = null) {
    for (const s of table.seats) {
      if (!s || s.isBot) continue;
      if (specificUserId && s.userId !== specificUserId) continue;
      const evalNow =
        s.inHand && !s.folded && s.holeCards.length === 2 && table.communityCards.length >= 3
          ? evaluateBestHand([...s.holeCards, ...table.communityCards])
          : null;
      io.to(s.userId).emit("poker:holeCards", {
        tableId: table.id,
        handNumber: table.handNumber,
        seatIndex: s.seatIndex,
        cards: s.inHand ? s.holeCards : [],
        currentHandEs: evalNow ? evalNow.nameEs : null,
        currentHandEn: evalNow ? evalNow.nameEn : null,
      });
    }
  }

  function syncBots(table) {
    const humans = table.seats.filter((s) => s && !s.isBot);
    // Remove all bots if no humans are at the table (saves CPU completely when empty!)
    const targetBotCount = humans.length === 0 ? 0 : Math.min(table.desiredBots, MAX_SEATS - humans.length);

    let currentBotSeats = getOccupiedIndices(table, (s) => s.isBot);

    // Top up busted bots between hands
    if (table.phase === "waiting" || table.phase === "showdown") {
      for (const idx of currentBotSeats) {
        const bot = table.seats[idx];
        if (bot.chips < table.bigBlind * 4) {
          bot.chips = table.defaultBuyIn;
        }
      }
    }

    // Remove excess bots (only when waiting/showdown or not in hand)
    while (currentBotSeats.length > targetBotCount) {
      const idx = currentBotSeats.pop();
      const bot = table.seats[idx];
      if (!bot.inHand || table.phase === "waiting" || table.phase === "showdown") {
        table.seats[idx] = null;
      } else {
        bot.pendingStand = true;
      }
    }

    // Add needed bots to empty seats
    const usedBotIds = new Set(table.seats.filter((s) => s && s.isBot).map((s) => s.userId));
    while (getOccupiedIndices(table, (s) => s.isBot).length < targetBotCount) {
      const freeIdx = table.seats.findIndex((s) => s === null);
      if (freeIdx === -1) break;
      const candidate = GLADIATOR_BOTS.find((b) => !usedBotIds.has(b.id));
      if (!candidate) break;
      usedBotIds.add(candidate.id);
      table.seats[freeIdx] = {
        seatIndex: freeIdx,
        userId: candidate.id,
        username: candidate.name,
        profilePicture: candidate.avatar,
        level: candidate.level,
        isBot: true,
        botMeta: candidate,
        chips: table.defaultBuyIn,
        totalBoughtIn: table.defaultBuyIn,
        inHand: false,
        folded: false,
        allIn: false,
        actedThisRound: false,
        roundBet: 0,
        handContribution: 0,
        holeCards: [],
        lastAction: null,
        evaluatedHand: null,
        pendingStand: false,
        disconnectedAt: null,
      };
    }
  }

  async function cashOutSeat(table, seatIndex, reason = "stand") {
    const seat = table.seats[seatIndex];
    if (!seat) return;
    table.seats[seatIndex] = null;

    if (seat.isBot) return;

    const uid = seat.userId;
    userSeatedTable.delete(uid);

    const refund = Math.max(0, Math.floor(seat.chips));
    const netProfit = Math.max(0, refund - seat.totalBoughtIn);

    try {
      // Delete persistent escrow first so crash recovery can never double-credit
      await clearPokerSession(uid);
      if (refund > 0) {
        const updated = await creditUser(uid, refund, netProfit);
        if (updated) {
          io.to(uid).emit("userDataUpdated", {
            walletBalance: updated.walletBalance,
            xp: updated.xp,
            level: updated.level,
          });
        }
      }
      io.to(uid).emit("poker:stoodUp", { tableId: table.id, refunded: refund, reason });
    } catch (err) {
      console.error("[poker] cashOutSeat error:", err);
    }
  }

  async function cleanupPendingStands(table) {
    for (let i = 0; i < MAX_SEATS; i++) {
      const s = table.seats[i];
      if (!s) continue;
      const timedOutDisconnect =
        !s.isBot && s.disconnectedAt && Date.now() - s.disconnectedAt >= DISCONNECT_GRACE_MS;
      const bustedHuman = !s.isBot && s.chips < table.bigBlind;
      if (s.pendingStand || timedOutDisconnect || bustedHuman) {
        await cashOutSeat(table, i, bustedHuman ? "busted" : timedOutDisconnect ? "disconnect" : "stand");
      }
    }
    syncBots(table);
  }

  function scheduleNextHand(table, delayMs = nextHandDelayMs) {
    clearTimers(table);
    table.phase = "waiting";
    table.activeSeat = -1;
    table.turnEndsAt = 0;

    table.phaseTimer = setTimeout(async () => {
      await cleanupPendingStands(table);
      const ready = getOccupiedIndices(table, (s) => s.chips >= table.bigBlind);
      const hasHuman = table.seats.some((s) => s && !s.isBot);
      if (ready.length >= 2 && hasHuman) {
        startHand(table);
      } else {
        table.phase = "waiting";
        table.pot = 0;
        table.communityCards = [];
        table.lastWinners = [];
        broadcastTable(table);
      }
    }, delayMs);
  }

  function postBlind(table, seatIdx, blindAmount, label) {
    const seat = table.seats[seatIdx];
    const paid = Math.min(seat.chips, blindAmount);
    seat.chips -= paid;
    seat.roundBet += paid;
    seat.handContribution += paid;
    table.pot += paid;
    seat.lastAction = label;
    if (seat.chips === 0) seat.allIn = true;
    return paid;
  }

  function startHand(table) {
    clearTimers(table);
    const eligible = getOccupiedIndices(table, (s) => s.chips >= table.bigBlind);
    if (eligible.length < 2) {
      table.phase = "waiting";
      broadcastTable(table);
      return;
    }

    table.handNumber += 1;
    table.phase = "preflop";
    table.pot = 0;
    table.communityCards = [];
    table.lastWinners = [];
    table.lastReveal = null;

    // Provably Fair deck shuffle
    table.serverSeed = crypto.randomBytes(32).toString("hex");
    table.handHash = fairnessHash(table.serverSeed);
    table.deck = shuffleDeckFair(table.serverSeed, table.handNumber);

    for (let i = 0; i < MAX_SEATS; i++) {
      const s = table.seats[i];
      if (!s) continue;
      s.inHand = s.chips >= table.bigBlind;
      s.folded = false;
      s.allIn = false;
      s.actedThisRound = false;
      s.roundBet = 0;
      s.handContribution = 0;
      s.holeCards = [];
      s.lastAction = null;
      s.evaluatedHand = null;
    }

    // Advance Dealer button clockwise
    table.dealerSeat = nextOccupiedFrom(table, table.dealerSeat, (s) => s.inHand);
    const inHandSeats = getOccupiedIndices(table, (s) => s.inHand);

    if (inHandSeats.length === 2) {
      // Heads-Up official rule: Dealer posts Small Blind, acts first pre-flop
      table.sbSeat = table.dealerSeat;
      table.bbSeat = nextOccupiedFrom(table, table.dealerSeat, (s) => s.inHand);
    } else {
      table.sbSeat = nextOccupiedFrom(table, table.dealerSeat, (s) => s.inHand);
      table.bbSeat = nextOccupiedFrom(table, table.sbSeat, (s) => s.inHand);
    }

    // Deal 2 private hole cards to every seated player in hand
    for (const idx of inHandSeats) {
      table.seats[idx].holeCards = [table.deck.pop(), table.deck.pop()];
    }

    // Post Blinds
    postBlind(table, table.sbSeat, table.smallBlind, "SB");
    const bbPaid = postBlind(table, table.bbSeat, table.bigBlind, "BB");
    table.currentBet = Math.max(table.smallBlind, bbPaid);
    table.minRaise = table.bigBlind;

    pushLog(
      table,
      `Mano #${table.handNumber} · Ciegas $${table.smallBlind}/$${table.bigBlind}`,
      `Hand #${table.handNumber} · Blinds $${table.smallBlind}/$${table.bigBlind}`
    );

    // First to act pre-flop is left of Big Blind (or Dealer/SB in Heads-Up)
    const firstActor = nextOccupiedFrom(table, table.bbSeat, (s) => s.inHand && !s.folded && !s.allIn);
    broadcastTable(table);
    sendPrivateHoleCards(table);

    if (firstActor === -1) {
      advanceStreet(table);
    } else {
      setTurn(table, firstActor);
    }
  }

  function isBettingRoundComplete(table) {
    const active = getOccupiedIndices(table, (s) => s.inHand && !s.folded);
    if (active.length <= 1) return true;
    const canAct = active.filter((idx) => !table.seats[idx].allIn);
    if (canAct.length === 0) return true;
    return canAct.every((idx) => {
      const s = table.seats[idx];
      return s.actedThisRound && s.roundBet === table.currentBet;
    });
  }

  function setTurn(table, seatIndex) {
    clearTimers(table);
    table.activeSeat = seatIndex;
    const seat = table.seats[seatIndex];
    if (!seat) return;

    if (seat.isBot) {
      const thinkMs = 750 + Math.floor(Math.random() * 850);
      table.turnEndsAt = Date.now() + thinkMs;
      broadcastTable(table);
      table.turnTimer = setTimeout(() => {
        const decision = decideBotAction(seat, table);
        applyAction(table, seatIndex, decision.action, decision.amount);
      }, thinkMs);
    } else {
      const timeoutMs = seat.disconnectedAt ? 4000 : humanTurnMs;
      table.turnEndsAt = Date.now() + timeoutMs;
      broadcastTable(table);
      table.turnTimer = setTimeout(() => {
        const toCall = Math.max(0, table.currentBet - seat.roundBet);
        applyAction(table, seatIndex, toCall === 0 ? "check" : "fold", 0, true);
      }, timeoutMs);
    }
  }

  function applyAction(table, seatIndex, action, rawAmount = 0, isTimeout = false) {
    if (table.activeSeat !== seatIndex) return { ok: false, message: "Not your turn" };
    if (!["preflop", "flop", "turn", "river"].includes(table.phase)) {
      return { ok: false, message: "Hand not active" };
    }

    const seat = table.seats[seatIndex];
    if (!seat || !seat.inHand || seat.folded || seat.allIn) {
      return { ok: false, message: "Seat cannot act" };
    }

    clearTimers(table);

    const toCall = Math.max(0, table.currentBet - seat.roundBet);
    let act = String(action || "").toLowerCase();

    if (act === "check" && toCall > 0) {
      return { ok: false, message: "Cannot check when facing a bet" };
    }

    if (act === "fold") {
      seat.folded = true;
      seat.actedThisRound = true;
      seat.lastAction = isTimeout ? "timeout_fold" : "fold";
      pushLog(table, `${seat.username} se retira`, `${seat.username} folds`);
    } else if (act === "check") {
      seat.actedThisRound = true;
      seat.lastAction = "check";
    } else if (act === "call") {
      const paid = Math.min(seat.chips, toCall);
      seat.chips -= paid;
      seat.roundBet += paid;
      seat.handContribution += paid;
      table.pot += paid;
      seat.actedThisRound = true;
      if (seat.chips === 0) {
        seat.allIn = true;
        seat.lastAction = "allin";
        pushLog(table, `${seat.username} va ALL-IN ($${seat.roundBet})`, `${seat.username} goes ALL-IN ($${seat.roundBet})`);
      } else {
        seat.lastAction = `call`;
      }
    } else if (act === "raise" || act === "allin") {
      const maxTotalBet = seat.roundBet + seat.chips;
      let targetBet = act === "allin" ? maxTotalBet : Math.floor(Number(rawAmount) || 0);
      const minLegalRaise = Math.min(maxTotalBet, table.currentBet + table.minRaise);

      if (targetBet < minLegalRaise) {
        targetBet = minLegalRaise;
      }
      if (targetBet > maxTotalBet) {
        targetBet = maxTotalBet;
      }

      const added = Math.max(0, targetBet - seat.roundBet);
      if (added <= 0) {
        return { ok: false, message: "Invalid raise amount" };
      }

      seat.chips -= added;
      seat.roundBet += added;
      seat.handContribution += added;
      table.pot += added;

      if (seat.roundBet > table.currentBet) {
        const raiseDelta = seat.roundBet - table.currentBet;
        if (raiseDelta >= table.minRaise) {
          table.minRaise = raiseDelta;
        }
        table.currentBet = seat.roundBet;
        // Re-open action for all other active non-all-in players
        for (let i = 0; i < MAX_SEATS; i++) {
          const other = table.seats[i];
          if (other && i !== seatIndex && other.inHand && !other.folded && !other.allIn) {
            other.actedThisRound = false;
          }
        }
      }

      seat.actedThisRound = true;
      if (seat.chips === 0) {
        seat.allIn = true;
        seat.lastAction = "allin";
        pushLog(table, `${seat.username} va ALL-IN ($${seat.roundBet})`, `${seat.username} goes ALL-IN ($${seat.roundBet})`);
      } else {
        seat.lastAction = "raise";
        pushLog(table, `${seat.username} sube a $${seat.roundBet}`, `${seat.username} raises to $${seat.roundBet}`);
      }
    } else {
      return { ok: false, message: "Invalid action" };
    }

    // Check if everyone else folded -> instant win!
    const remaining = getOccupiedIndices(table, (s) => s.inHand && !s.folded);
    if (remaining.length <= 1) {
      resolveShowdown(table, true);
      return { ok: true };
    }

    if (isBettingRoundComplete(table)) {
      advanceStreet(table);
    } else {
      const nextSeat = nextOccupiedFrom(
        table,
        seatIndex,
        (s) => s.inHand && !s.folded && !s.allIn && (!s.actedThisRound || s.roundBet < table.currentBet)
      );
      if (nextSeat === -1) {
        advanceStreet(table);
      } else {
        setTurn(table, nextSeat);
      }
    }
    return { ok: true };
  }

  function advanceStreet(table) {
    clearTimers(table);
    // Reset per-street betting state
    for (const s of table.seats) {
      if (!s) continue;
      s.roundBet = 0;
      s.actedThisRound = false;
      if (!s.folded && !s.allIn) s.lastAction = null;
    }
    table.currentBet = 0;
    table.minRaise = table.bigBlind;
    table.activeSeat = -1;

    if (table.phase === "preflop") {
      table.phase = "flop";
      table.deck.pop(); // burn
      table.communityCards.push(table.deck.pop(), table.deck.pop(), table.deck.pop());
    } else if (table.phase === "flop") {
      table.phase = "turn";
      table.deck.pop(); // burn
      table.communityCards.push(table.deck.pop());
    } else if (table.phase === "turn") {
      table.phase = "river";
      table.deck.pop(); // burn
      table.communityCards.push(table.deck.pop());
    } else {
      resolveShowdown(table, false);
      return;
    }

    broadcastTable(table);
    sendPrivateHoleCards(table);

    // If <= 1 player can still bet (everyone else all-in), run out the remaining streets dramatically
    const canAct = getOccupiedIndices(table, (s) => s.inHand && !s.folded && !s.allIn);
    if (canAct.length <= 1) {
      table.phaseTimer = setTimeout(() => advanceStreet(table), 1100);
      return;
    }

    // Post-flop first actor is left of Dealer button
    const firstActor = nextOccupiedFrom(table, table.dealerSeat, (s) => s.inHand && !s.folded && !s.allIn);
    if (firstActor === -1) {
      table.phaseTimer = setTimeout(() => advanceStreet(table), 1000);
    } else {
      setTurn(table, firstActor);
    }
  }

  function resolveShowdown(table, wonByFold) {
    clearTimers(table);
    table.phase = "showdown";
    table.activeSeat = -1;
    table.turnEndsAt = 0;

    const contributions = [];
    let hasBotInHand = false;
    let totalContributed = 0;
    for (let i = 0; i < MAX_SEATS; i++) {
      const s = table.seats[i];
      if (!s || !s.inHand) continue;
      if (s.isBot && s.handContribution > 0) hasBotInHand = true;
      totalContributed += s.handContribution;
      contributions.push({ seatIndex: i, contributed: s.handContribution, folded: s.folded });
      if (!wonByFold && !s.folded && table.communityCards.length >= 5) {
        s.evaluatedHand = evaluateBestHand([...s.holeCards, ...table.communityCards]);
      }
    }

    const sidePots = computeSidePots(contributions);
    const { rate: rakeRate, cap: rakeCap } = computeHandRakePolicy(table, wonByFold, hasBotInHand);
    let remainingRakeCap = rakeCap;
    let totalRakeTaken = 0;

    const payoutsBySeat = new Map();

    for (const sp of sidePots) {
      let distributable = sp.amount;
      if (rakeRate > 0 && remainingRakeCap > 0 && (sp.eligibleSeats.length >= 2 || wonByFold)) {
        const rake = Math.min(remainingRakeCap, Math.floor(sp.amount * rakeRate));
        distributable -= rake;
        remainingRakeCap -= rake;
        totalRakeTaken += rake;
      }

      let potWinners = [];
      if (sp.eligibleSeats.length === 1 || wonByFold) {
        potWinners = sp.eligibleSeats.slice(0, 1);
      } else {
        let bestScore = -1;
        for (const idx of sp.eligibleSeats) {
          const score = table.seats[idx]?.evaluatedHand?.score ?? -1;
          if (score > bestScore) {
            bestScore = score;
            potWinners = [idx];
          } else if (score === bestScore) {
            potWinners.push(idx);
          }
        }
      }

      if (potWinners.length > 0) {
        const share = Math.floor(distributable / potWinners.length);
        let remainder = distributable - share * potWinners.length;
        for (const wIdx of potWinners) {
          const bonus = remainder > 0 ? 1 : 0;
          if (remainder > 0) remainder--;
          payoutsBySeat.set(wIdx, (payoutsBySeat.get(wIdx) || 0) + share + bonus);
        }
      }
    }

    const winners = [];
    for (const [seatIdx, amount] of payoutsBySeat.entries()) {
      const s = table.seats[seatIdx];
      if (!s || amount <= 0) continue;
      s.chips += amount;
      winners.push({
        seatIndex: seatIdx,
        userId: s.userId,
        username: s.username,
        amount,
        wonByFold,
        handNameEs: s.evaluatedHand ? s.evaluatedHand.nameEs : wonByFold ? "Por abandono" : "Ganador",
        handNameEn: s.evaluatedHand ? s.evaluatedHand.nameEn : wonByFold ? "By Fold" : "Winner",
        bestCards: s.evaluatedHand ? s.evaluatedHand.bestCards : [],
      });

      if (!s.isBot) {
        if (amount >= table.bigBlind * 5 || amount >= 200) {
          recordLiveWin(io, {
            username: s.username,
            userId: s.userId,
            game: "poker",
            multiplier: Math.max(1, Math.round((amount / Math.max(1, s.handContribution)) * 100) / 100),
            payout: amount,
          });
        }
      }
    }

    // Persist updated human chip stacks to MongoDB escrow so restarts never erase winnings
    persistHumanSessions(table);

    // Award XP strictly proportional to ACTUAL rake paid (100 XP per $1 rake -> max 40% rakeback,
    // mathematically impossible to farm +EV XP regardless of stack size!).
    if (totalContributed > 0 && totalRakeTaken > 0) {
      for (const s of table.seats) {
        if (!s || s.isBot || !s.inHand || s.handContribution <= 0) continue;
        if (table.communityCards.length >= 3) {
          trackMission(io, s.userId, "bet_total", s.handContribution);
        }
        const rakeShare = totalRakeTaken * (s.handContribution / totalContributed);
        const fairXp = Math.floor(rakeShare * 100);
        if (fairXp > 0) {
          awardUserXp(s.userId, fairXp).catch(() => {});
        }
      }
    }

    table.lastWinners = winners;
    table.lastReveal = {
      hash: table.handHash,
      serverSeed: table.serverSeed,
      handNumber: table.handNumber,
    };

    if (winners.length > 0) {
      const wNames = winners.map((w) => `${w.username} (+$${w.amount})`).join(", ");
      const hEs = winners[0].handNameEs;
      const hEn = winners[0].handNameEn;
      pushLog(table, `🏆 ${wNames} · ${hEs}`, `🏆 ${wNames} · ${hEn}`);
    }

    broadcastTable(table);
    sendPrivateHoleCards(table);

    table.phaseTimer = setTimeout(() => {
      scheduleNextHand(table, 900);
    }, showdownPauseMs);
  }

  // -------------------------------------------------------------------------
  // Socket.io connection & event handlers
  // -------------------------------------------------------------------------
  io.on("connection", (socket) => {
    const uid = socket.userId ? socket.userId.toString() : null;

    // Clear disconnect marker if seated player reconnects!
    if (uid && userSeatedTable.has(uid)) {
      const tid = userSeatedTable.get(uid);
      const t = tables.get(tid);
      if (t) {
        const seat = t.seats.find((s) => s && !s.isBot && s.userId === uid);
        if (seat) seat.disconnectedAt = null;
      }
    }

    socket.on("poker:lobby", safeSocketHandler("poker:lobby", () => {
      if (socket.isRateLimited && socket.isRateLimited()) return;
      socket.emit("poker:lobbyState", buildLobbySummary());
    }));

    socket.on("poker:joinTable", safeSocketHandler("poker:joinTable", (payload) => {
      if (socket.isRateLimited && socket.isRateLimited()) return;
      const data = payload && typeof payload === "object" ? payload : {};
      const tid = String(data.tableId || "bronze");
      const table = tables.get(tid);
      if (!table) return;

      for (const otherId of tables.keys()) {
        if (otherId !== tid) socket.leave(`poker:${otherId}`);
      }
      socket.join(`poker:${tid}`);
      socket.emit("poker:state", buildPublicTableState(table));
      socket.emit("poker:lobbyState", buildLobbySummary());
      if (uid) sendPrivateHoleCards(table, uid);
    }));

    socket.on("poker:sit", safeSocketHandler("poker:sit", async (payload, ack) => {
      const data = payload && typeof payload === "object" ? payload : {};
      const reply = (res) => {
        if (typeof ack === "function") ack(res);
      };
      if (!uid) return reply({ ok: false, message: "Login required" });
      if (socket.isRateLimited && socket.isRateLimited()) {
        return reply({ ok: false, message: "Too many requests" });
      }
      if (pendingUserOps.has(uid)) return reply({ ok: false, message: "Operation in progress" });
      if (userSeatedTable.has(uid)) {
        return reply({ ok: false, message: "Already seated at a table" });
      }

      const tid = String(data.tableId || "bronze");
      const table = tables.get(tid);
      if (!table) return reply({ ok: false, message: "Table not found" });

      const buyIn = Math.floor(Number(data.buyIn) || 0);
      if (!Number.isFinite(buyIn) || buyIn < table.minBuyIn || buyIn > table.maxBuyIn) {
        return reply({ ok: false, message: "Invalid buy-in amount" });
      }

      // Find requested seat or first empty seat (bump an idle bot if table is full of bots)
      let seatIdx = Number.isInteger(data.seatIndex) ? data.seatIndex : -1;
      if (seatIdx < 0 || seatIdx >= MAX_SEATS || table.seats[seatIdx] !== null) {
        seatIdx = table.seats.findIndex((s) => s === null);
      }
      if (seatIdx === -1) {
        seatIdx = table.seats.findIndex((s) => s && s.isBot && (!s.inHand || table.phase === "waiting"));
        if (seatIdx !== -1) table.seats[seatIdx] = null;
      }
      if (seatIdx === -1) {
        return reply({ ok: false, message: "Table is full" });
      }

      pendingUserOps.add(uid);
      try {
        const userDoc = await User.findById(uid).select("username profilePicture level").lean();
        if (!userDoc) return reply({ ok: false, message: "User not found" });

        // Anti-laundering gate: Bronze with bots is open to all; Gold/Emperor & 0-bot PvP require Level 5+
        const userLevel = userDoc.level || 0;
        if ((tid !== "bronze" || table.desiredBots === 0) && userLevel < MIN_PVP_OR_HIGH_STAKE_LEVEL) {
          return reply({
            ok: false,
            message: `You must be at least level ${MIN_PVP_OR_HIGH_STAKE_LEVEL} for high-stake or private PvP poker tables`,
          });
        }

        // Charge buy-in atomically (NO XP on buy-in -> prevents sit/stand XP farming)
        const charged = await chargeUser(uid, buyIn, { awardXp: false });
        if (!charged) return reply({ ok: false, message: "Insufficient balance" });

        // Re-verify seat is still free after await
        if (table.seats[seatIdx] !== null) {
          seatIdx = table.seats.findIndex((s) => s === null);
          if (seatIdx === -1) {
            await creditUser(uid, buyIn, 0);
            return reply({ ok: false, message: "Table is full" });
          }
        }

        table.seats[seatIdx] = {
          seatIndex: seatIdx,
          userId: uid,
          username: userDoc.username,
          profilePicture: publicAvatarUrl(uid, userDoc.profilePicture),
          level: userLevel,
          isBot: false,
          botMeta: null,
          chips: buyIn,
          totalBoughtIn: buyIn,
          inHand: false,
          folded: false,
          allIn: false,
          actedThisRound: false,
          roundBet: 0,
          handContribution: 0,
          holeCards: [],
          lastAction: null,
          evaluatedHand: null,
          pendingStand: false,
          disconnectedAt: null,
        };
        userSeatedTable.set(uid, tid);
        await upsertPokerSession(uid, tid, buyIn, buyIn);

        io.to(uid).emit("userDataUpdated", {
          walletBalance: charged.walletBalance,
          xp: charged.xp,
          level: charged.level,
        });

        socket.join(`poker:${tid}`);
        syncBots(table);
        pushLog(table, `${userDoc.username} se sentó con $${buyIn}`, `${userDoc.username} joined with $${buyIn}`);
        broadcastTable(table);
        io.emit("poker:lobbyState", buildLobbySummary());

        if (table.phase === "waiting") {
          const ready = getOccupiedIndices(table, (s) => s.chips >= table.bigBlind);
          if (ready.length >= 2) {
            scheduleNextHand(table, 1100);
          }
        }

        reply({ ok: true, seatIndex: seatIdx, walletBalance: charged.walletBalance });
      } catch (err) {
        console.error("[poker:sit] error:", err);
        reply({ ok: false, message: "Internal error" });
      } finally {
        pendingUserOps.delete(uid);
      }
    }));

    socket.on("poker:stand", safeSocketHandler("poker:stand", async (payload, ack) => {
      const data = payload && typeof payload === "object" ? payload : {};
      const reply = (res) => {
        if (typeof ack === "function") ack(res);
      };
      if (!uid) return reply({ ok: false, message: "Login required" });
      if (socket.isRateLimited && socket.isRateLimited()) {
        return reply({ ok: false, message: "Too many requests" });
      }
      if (pendingUserOps.has(uid)) return reply({ ok: false, message: "Operation in progress" });

      const tid = String(data.tableId || userSeatedTable.get(uid) || "");
      const table = tables.get(tid);
      if (!table) return reply({ ok: false, message: "Table not found" });

      const seatIdx = table.seats.findIndex((s) => s && !s.isBot && s.userId === uid);
      if (seatIdx === -1) return reply({ ok: false, message: "Not seated" });

      const seat = table.seats[seatIdx];
      const activeInHand =
        seat.inHand && !seat.folded && ["preflop", "flop", "turn", "river"].includes(table.phase);

      if (activeInHand) {
        seat.pendingStand = true;
        if (table.activeSeat === seatIdx) {
          applyAction(table, seatIdx, "fold");
        } else {
          broadcastTable(table);
        }
        return reply({ ok: true, pending: true });
      }

      pendingUserOps.add(uid);
      try {
        await cashOutSeat(table, seatIdx, "stand");
        syncBots(table);
        broadcastTable(table);
        io.emit("poker:lobbyState", buildLobbySummary());
        reply({ ok: true, pending: false });
      } finally {
        pendingUserOps.delete(uid);
      }
    }));

    socket.on("poker:rebuy", safeSocketHandler("poker:rebuy", async (payload, ack) => {
      const data = payload && typeof payload === "object" ? payload : {};
      const reply = (res) => {
        if (typeof ack === "function") ack(res);
      };
      if (!uid) return reply({ ok: false, message: "Login required" });
      if (socket.isRateLimited && socket.isRateLimited()) {
        return reply({ ok: false, message: "Too many requests" });
      }
      if (pendingUserOps.has(uid)) return reply({ ok: false, message: "Operation in progress" });

      const tid = String(data.tableId || userSeatedTable.get(uid) || "");
      const table = tables.get(tid);
      if (!table) return reply({ ok: false, message: "Table not found" });

      const seat = table.seats.find((s) => s && !s.isBot && s.userId === uid);
      if (!seat) return reply({ ok: false, message: "Not seated" });

      // Block mid-hand angle-shooting (seeing AA/KK then topping up 10x deeper mid-hand)
      const activeInHand =
        seat.inHand && !seat.folded && ["preflop", "flop", "turn", "river"].includes(table.phase);
      if (activeInHand) {
        return reply({ ok: false, message: "Wait until the current hand finishes to rebuy" });
      }

      const amount = Math.floor(Number(data.amount) || 0);
      if (amount < table.bigBlind || seat.chips + amount > table.maxBuyIn) {
        return reply({ ok: false, message: "Invalid rebuy amount" });
      }

      pendingUserOps.add(uid);
      try {
        const charged = await chargeUser(uid, amount, { awardXp: false });
        if (!charged) return reply({ ok: false, message: "Insufficient balance" });

        // Re-verify seat is still seated after async DB write
        const liveSeat = table.seats.find((s) => s && !s.isBot && s.userId === uid);
        if (!liveSeat) {
          await creditUser(uid, amount, 0);
          return reply({ ok: false, message: "Not seated" });
        }

        liveSeat.chips += amount;
        liveSeat.totalBoughtIn += amount;
        await upsertPokerSession(uid, table.id, liveSeat.chips, liveSeat.totalBoughtIn);

        io.to(uid).emit("userDataUpdated", {
          walletBalance: charged.walletBalance,
          xp: charged.xp,
          level: charged.level,
        });
        broadcastTable(table);
        reply({ ok: true, chips: liveSeat.chips, walletBalance: charged.walletBalance });
      } finally {
        pendingUserOps.delete(uid);
      }
    }));

    socket.on("poker:setBots", safeSocketHandler("poker:setBots", (payload, ack) => {
      const data = payload && typeof payload === "object" ? payload : {};
      const reply = (res) => {
        if (typeof ack === "function") ack(res);
      };
      if (!uid) return reply({ ok: false, message: "Login required" });
      if (socket.isRateLimited && socket.isRateLimited()) {
        return reply({ ok: false, message: "Too many requests" });
      }
      const tid = String(data.tableId || "");
      const table = tables.get(tid);
      if (!table) return reply({ ok: false, message: "Table not found" });
      const seat = table.seats.find((s) => s && !s.isBot && s.userId === uid);
      if (!seat) return reply({ ok: false, message: "Must be seated to configure bots" });

      // Prevent one player from altering bots while other human players share the table
      const humanCount = table.seats.filter((s) => s && !s.isBot).length;
      if (humanCount > 1) {
        return reply({
          ok: false,
          message: "Bot count can only be changed when you are the only human player at the table",
        });
      }

      const now = Date.now();
      if (table.lastBotChangeAt && now - table.lastBotChangeAt < 10000) {
        return reply({ ok: false, message: "Please wait a few seconds before changing bots again" });
      }

      const count = Math.max(0, Math.min(5, Math.floor(Number(data.count) || 0)));
      if (count === 0 && (seat.level || 0) < MIN_PVP_OR_HIGH_STAKE_LEVEL) {
        return reply({
          ok: false,
          message: `You must be at least level ${MIN_PVP_OR_HIGH_STAKE_LEVEL} for high-stake or private PvP poker tables`,
        });
      }

      table.lastBotChangeAt = now;
      table.desiredBots = count;
      syncBots(table);
      broadcastTable(table);
      io.emit("poker:lobbyState", buildLobbySummary());

      if (table.phase === "waiting") {
        const ready = getOccupiedIndices(table, (s) => s.chips >= table.bigBlind);
        if (ready.length >= 2) scheduleNextHand(table, 900);
      }
      reply({ ok: true, desiredBots: table.desiredBots });
    }));

    socket.on("poker:action", safeSocketHandler("poker:action", (payload, ack) => {
      const data = payload && typeof payload === "object" ? payload : {};
      const reply = (res) => {
        if (typeof ack === "function") ack(res);
      };
      if (!uid) return reply({ ok: false, message: "Login required" });
      if (socket.isRateLimited && socket.isRateLimited()) {
        return reply({ ok: false, message: "Too many requests" });
      }
      const tid = String(data.tableId || userSeatedTable.get(uid) || "");
      const table = tables.get(tid);
      if (!table) return reply({ ok: false, message: "Table not found" });

      const seatIdx = table.seats.findIndex((s) => s && !s.isBot && s.userId === uid);
      if (seatIdx === -1) return reply({ ok: false, message: "Not seated" });

      const res = applyAction(table, seatIdx, data.action, data.amount);
      reply(res);
    }));

    socket.on("disconnect", safeSocketHandler("poker:disconnect", () => {
      if (!uid || !userSeatedTable.has(uid)) return;
      const tid = userSeatedTable.get(uid);
      const table = tables.get(tid);
      if (!table) return;
      const seatIdx = table.seats.findIndex((s) => s && !s.isBot && s.userId === uid);
      if (seatIdx === -1) return;
      table.seats[seatIdx].disconnectedAt = Date.now();

      // If waiting between hands, schedule safe cashout after grace period
      if (table.phase === "waiting") {
        setTimeout(async () => {
          const s = table.seats[seatIdx];
          if (s && !s.isBot && s.userId === uid && s.disconnectedAt && Date.now() - s.disconnectedAt >= DISCONNECT_GRACE_MS) {
            await cashOutSeat(table, seatIdx, "disconnect");
            syncBots(table);
            broadcastTable(table);
            io.emit("poker:lobbyState", buildLobbySummary());
          }
        }, DISCONNECT_GRACE_MS + 500);
      }
    }));
  });

  return {
    tables,
    buildLobbySummary,
    buildPublicTableState,
    recoverOrphanSessions,
    gracefulShutdown,
  };
}

module.exports = pokerHoldemGame;
module.exports.TABLE_PRESETS = TABLE_PRESETS;
module.exports.MIN_PVP_OR_HIGH_STAKE_LEVEL = MIN_PVP_OR_HIGH_STAKE_LEVEL;
module.exports.shuffleDeckFair = shuffleDeckFair;
module.exports.decideBotAction = decideBotAction;
module.exports.computeHandRakePolicy = computeHandRakePolicy;
