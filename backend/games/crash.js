const crypto = require("crypto");
const { chargeUser, creditUser } = require("../utils/economy");
const { GROWTH, multiplierAt, crashPointFromRandom } = require("../utils/crashMath");
const { trackMission } = require("../utils/missions");
const { recordLiveWin } = require("../utils/liveFeed");
const { safeSocketHandler } = require("../middleware/security");
const { publicAvatarUrl } = require("../utils/avatar");

const HISTORY_SIZE = 20;
const MAX_BET = 10000;
const MAX_PROFIT = 100000;
const BETTING_WINDOW_MS = 12000;
const CLIENT_SYNC_INTERVAL_MS = 1800; // mobile-friendly drift sync instead of 80ms broadcast spam

const freshState = () => ({
  gameBets: {},
  gamePlayers: {},
  crashPoint: 1.0,
  gameStartTime: null,
});

// what clients are allowed to see. NEVER include crashPoint: anyone with
// devtools open on the websocket would know where the round ends before
// betting. Auto-cashout targets are each player's own strategy, so they
// stay server-side too.
const publicView = (state) => ({
  gameBets: state.gameBets,
  gamePlayers: state.gamePlayers,
  gameStartTime: state.gameStartTime,
});

const crashGame = (io) => {
  let gameState = freshState();
  // bets are only accepted in the window between rounds
  let bettingOpen = true;
  // auto-cashout targets per user for the current round
  let autoCashouts = {};
  // provably fair: the crash point is derived from a server seed whose hash
  // is published BEFORE bets open, and the seed is revealed after the round
  let serverSeed = null;
  let seedHash = null;
  // last N crash points, sent to everyone (and to new connections)
  const history = [];
  const pendingBets = new Set();
  let nextRoundAt = Date.now() + BETTING_WINDOW_MS;
  let roundId = 0;

  const prepareRound = () => {
    roundId += 1;
    serverSeed = crypto.randomBytes(32).toString("hex");
    seedHash = crypto.createHash("sha256").update(serverSeed).digest("hex");
    // first 8 hex chars of the seed's own hash -> 32-bit int -> crash point
    const digest = crypto.createHash("sha256").update(`crash:${serverSeed}`).digest("hex");
    const h = parseInt(digest.slice(0, 8), 16);
    gameState.crashPoint = crashPointFromRandom(h);
    io.emit("crash:hash", seedHash);
  };

  io.on("connection", (socket) => {
    const sendSync = () => {
      socket.emit("crash:history", history);
      if (seedHash) socket.emit("crash:hash", seedHash);
      socket.emit("crash:gameState", publicView(gameState));
      socket.emit("crash:sync", {
        running: !bettingOpen && gameState.gameStartTime != null,
        elapsedMs: !bettingOpen && gameState.gameStartTime ? Math.max(0, Date.now() - gameState.gameStartTime) : 0,
        multiplier: !bettingOpen && gameState.gameStartTime ? calculateMultiplier() : 1.0,
        nextRoundInMs: bettingOpen ? Math.max(0, nextRoundAt - Date.now()) : 0,
        growth: GROWTH,
      });
    };

    // late joiners get the current history, round hash, bets and exact sync state right away
    sendSync();
    socket.on("crash:requestSync", safeSocketHandler("crash:requestSync", () => {
      if (socket.isRateLimited && socket.isRateLimited()) return;
      sendSync();
    }));

    socket.on("crash:bet", safeSocketHandler("crash:bet", async (payload, maybeAuto) => {
      if (socket.isRateLimited && socket.isRateLimited()) return;
      const userId = socket.userId ? socket.userId.toString() : null;
      if (!userId) return; // unauthenticated sockets can't bet
      if (!bettingOpen) return; // round already running

      // accept both the legacy number payload and { bet, autoCashout }
      let rawBet = payload;
      let autoCashout = maybeAuto;
      if (payload && typeof payload === "object") {
        rawBet = payload.bet;
        autoCashout = payload.autoCashout;
      }

      const bet = Number(rawBet);
      if (!Number.isFinite(bet) || !Number.isInteger(bet) || bet < 1 || bet > MAX_BET) {
        return;
      }

      autoCashout = Number(autoCashout);
      if (!Number.isFinite(autoCashout) || autoCashout < 1.01 || autoCashout > 1000) {
        autoCashout = null;
      }

      // one bet per round (guarded synchronously before async DB charge)
      if (pendingBets.has(userId) || Object.prototype.hasOwnProperty.call(gameState.gameBets, userId)) {
        return;
      }

      pendingBets.add(userId);
      const betRoundId = roundId;
      try {
        // atomically take the stake from the real balance (edge-weighted XP: 3 XP/$1)
        const updatedUser = await chargeUser(userId, bet, { xpMultiplier: 3 });
        if (!updatedUser) {
          return; // insufficient funds
        }

        // Re-check betting window & roundId after async DB write; refund cleanly if closed in-flight
        if (!bettingOpen || roundId !== betRoundId) {
          const refunded = await creditUser(userId, bet, 0);
          if (refunded) {
            io.to(userId.toString()).emit("userDataUpdated", {
              walletBalance: refunded.walletBalance,
              xp: refunded.xp,
              level: refunded.level,
            });
          }
          return;
        }

        gameState.gameBets[userId] = bet;
        gameState.gamePlayers[userId] = {
          _id: updatedUser._id,
          username: updatedUser.username,
          profilePicture: publicAvatarUrl(updatedUser),
          level: updatedUser.level,
          fixedItem: updatedUser.fixedItem,
          payout: null,
        };

        // Enforce MAX_PROFIT via forced auto-cashout target
        const forcedTarget = Math.floor(((MAX_PROFIT + bet) / bet) * 100) / 100;
        autoCashouts[userId] = autoCashout ? Math.min(autoCashout, forcedTarget) : forcedTarget;

        trackMission(io, userId, "bet_total", bet);

        io.to(userId.toString()).emit("userDataUpdated", {
          walletBalance: updatedUser.walletBalance,
          xp: updatedUser.xp,
          level: updatedUser.level,
        });

        io.emit("crash:gameState", publicView(gameState));
      } catch (err) {
        console.error("[crash:bet]", err);
      } finally {
        pendingBets.delete(userId);
      }
    }));


    socket.on("crash:cashout", safeSocketHandler("crash:cashout", async (callback) => {
      if (socket.isRateLimited && socket.isRateLimited()) {
        if (typeof callback === "function") callback();
        return;
      }
      try {
        const userId = socket.userId ? socket.userId.toString() : null;
        const player = userId && gameState.gamePlayers[userId];

        // Reject cashouts before the round has actually started: prevents
        // pre-round oracle probing of crashPoint === 1.00 and zero-risk refunds.
        if (bettingOpen || !gameState.gameStartTime) {
          if (typeof callback === "function") callback();
          return;
        }

        // must have an active, not-yet-cashed-out bet
        if (!userId || !player || player.payout != null) {
          if (typeof callback === "function") callback();
          return;
        }

        const multiplier = calculateMultiplier();
        if (multiplier > 1.0 && multiplier < gameState.crashPoint) {
          await cashOutPlayer(userId, multiplier, socket);
        }

        if (typeof callback === "function") callback();
      } catch (err) {
        console.error("[crash:cashout]", err);
        if (typeof callback === "function") callback();
      }
    }));
  });

  // pays a player out at `multiplier` and broadcasts the update. Guarded by
  // the payout==null check so a player can only be paid once per round.
  const cashOutPlayer = async (userId, multiplier, socket = null) => {
    const player = gameState.gamePlayers[userId];
    if (!player || player.payout != null) return;

    const betAmount = gameState.gameBets[userId];
    const cleanMult = Math.floor(multiplier * 100) / 100;
    const rawPayout = Math.floor(betAmount * cleanMult * 100) / 100;
    const payout = Math.min(betAmount + MAX_PROFIT, rawPayout);
    const effectiveMult = Math.floor((payout / betAmount) * 100) / 100;

    // mark as paid BEFORE the async credit so the auto-cashout loop can't
    // double-pay while the DB write is in flight
    player.payout = effectiveMult;

    const netProfit = Math.max(0, Math.floor((payout - betAmount) * 100) / 100);
    const updatedUser = await creditUser(userId, payout, netProfit);

    if (effectiveMult >= 2 && betAmount >= 50) {
      trackMission(io, userId, "crash_2x");
    }

    recordLiveWin(io, {
      username: player.username,
      userId,
      game: "crash",
      multiplier: effectiveMult,
      payout,
    });

    if (updatedUser) {
      io.to(userId.toString()).emit("userDataUpdated", {
        walletBalance: updatedUser.walletBalance,
        xp: updatedUser.xp,
        level: updatedUser.level,
      });
    }

    io.emit("crash:gameState", publicView(gameState));

    const cashoutEvent = { userId, payout, multiplier: effectiveMult };
    if (socket) {
      socket.emit("crash:cashoutSuccess", cashoutEvent);
    } else {
      // auto-cashout: notify through the user's private room
      io.to(userId.toString()).emit("crash:cashoutSuccess", cashoutEvent);
    }
  };

  const calculateMultiplier = () => {
    if (!gameState.gameStartTime) return 1.0; // no round running

    const timeElapsed = (Date.now() - gameState.gameStartTime) / 1000; // seconds
    return multiplierAt(timeElapsed, gameState.crashPoint);
  };

  const runRound = () => {
    bettingOpen = false;
    gameState.gameStartTime = Date.now();
    io.emit("crash:start", { startedAt: gameState.gameStartTime, growth: GROWTH });

    let lastSyncEmit = gameState.gameStartTime;

    const multiplierInterval = setInterval(async () => {
      const currentMultiplier = calculateMultiplier();

      // server-side auto-cashout: fires even if the player's tab lags
      if (currentMultiplier < gameState.crashPoint) {
        for (const userId of Object.keys(autoCashouts)) {
          const target = autoCashouts[userId];
          const player = gameState.gamePlayers[userId];
          if (player && player.payout == null && currentMultiplier >= target) {
            delete autoCashouts[userId];
            cashOutPlayer(userId, target).catch((err) => console.log(err));
          }
        }
      }

      if (currentMultiplier >= gameState.crashPoint) {
        // last chance for auto-cashouts: a single 80ms tick can jump past a
        // player's target AND the crash point at once. If the target was
        // strictly below the crash point, the player earned that payout.
        for (const userId of Object.keys(autoCashouts)) {
          const target = autoCashouts[userId];
          const player = gameState.gamePlayers[userId];
          if (player && player.payout == null && target < gameState.crashPoint) {
            delete autoCashouts[userId];
            cashOutPlayer(userId, target).catch((err) => console.log(err));
          }
        }

        clearInterval(multiplierInterval);
        io.emit("crash:result", gameState.crashPoint);
        // reveal the seed so anyone can verify hash + crash point
        io.emit("crash:reveal", { serverSeed, crashPoint: gameState.crashPoint });

        history.unshift(gameState.crashPoint);
        if (history.length > HISTORY_SIZE) history.pop();
        io.emit("crash:history", history);

        // reset and reopen betting for the next round
        gameState = freshState();
        autoCashouts = {};
        bettingOpen = true;
        nextRoundAt = Date.now() + BETTING_WINDOW_MS;
        prepareRound();
        io.emit("crash:gameState", publicView(gameState));

        setTimeout(runRound, BETTING_WINDOW_MS); // betting window before the next round
      } else {
        // Mobile optimization: clients interpolate smoothly via requestAnimationFrame;
        // emit a lightweight sync heartbeat every ~1.8s instead of every 80ms.
        const now = Date.now();
        if (now - lastSyncEmit >= CLIENT_SYNC_INTERVAL_MS) {
          lastSyncEmit = now;
          io.emit("crash:multiplier", currentMultiplier);
        }
      }
    }, 80);
  };

  // open an initial betting window, then start the first round
  prepareRound();
  nextRoundAt = Date.now() + BETTING_WINDOW_MS;
  setTimeout(runRound, BETTING_WINDOW_MS);
};

module.exports = crashGame;
