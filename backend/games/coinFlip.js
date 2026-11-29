const crypto = require("crypto");
const { chargeUser, creditUser } = require("../utils/economy");
const { trackMission, MIN_MISSION_BET } = require("../utils/missions");
const { recordLiveWin } = require("../utils/liveFeed");
const { safeSocketHandler } = require("../middleware/security");
const { publicAvatarUrl } = require("../utils/avatar");

// winners are paid 1.95x (2.5% house edge / 97.5% RTP): fichas need a sink so
// the economy keeps its scarcity.
const PAYOUT_MULTIPLIER = 1.95;
const MAX_BET = 50000;

const freshState = () => ({
  heads: { players: {}, bets: {} },
  tails: { players: {}, bets: {} },
});

const coinFlip = (io) => {
  let gameState = freshState();
  // bets are only accepted in the window between flips
  let bettingOpen = true;
  let roundId = 1;
  const pendingBets = new Set();

  io.on("connection", (socket) => {
    socket.on("coinFlip:bet", safeSocketHandler("coinFlip:bet", async (rawBet, choice) => {
      if (socket.isRateLimited && socket.isRateLimited()) return;
      const userId = socket.userId ? socket.userId.toString() : null;
      if (!userId) return; // unauthenticated sockets can't bet
      if (!bettingOpen) return;

      const bet = Number(rawBet);
      if (choice !== 0 && choice !== 1) return;
      if (!Number.isFinite(bet) || !Number.isInteger(bet) || bet < 1 || bet > MAX_BET) return;

      const side = choice === 0 ? "heads" : "tails";
      const other = choice === 0 ? "tails" : "heads";

      // one bet per round, on a single side (guarded synchronously against race)
      if (
        pendingBets.has(userId) ||
        gameState[side].bets[userId] ||
        gameState[other].bets[userId]
      ) {
        return;
      }

      pendingBets.add(userId);
      const betRoundId = roundId;
      try {
        // atomically take the stake from the real balance (edge-weighted XP: 2.5 XP/$1)
        const updatedUser = await chargeUser(userId, bet, { xpMultiplier: 2.5 });
        if (!updatedUser) return; // insufficient funds

        // Re-check phase & roundId after async DB charge; refund if betting window closed in-flight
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

        trackMission(io, userId, "bet_total", bet);

        gameState[side].bets[userId] = bet;
        gameState[side].players[userId] = {
          _id: updatedUser._id,
          username: updatedUser.username,
          profilePicture: publicAvatarUrl(updatedUser),
          level: updatedUser.level,
          fixedItem: updatedUser.fixedItem,
        };

        io.to(userId.toString()).emit("userDataUpdated", {
          walletBalance: updatedUser.walletBalance,
          xp: updatedUser.xp,
          level: updatedUser.level,
        });

        io.emit("coinFlip:gameState", gameState);
      } catch (err) {
        console.error("[coinFlip:bet]", err);
      } finally {
        pendingBets.delete(userId);
      }
    }));
  });


  const calculatePayout = async (result) => {
    const winningSide = result === 0 ? "heads" : "tails";

    for (const userId in gameState[winningSide].bets) {
      try {
        const betAmount = gameState[winningSide].bets[userId];
        const updatedUser = await creditUser(
          userId,
          betAmount * PAYOUT_MULTIPLIER,
          betAmount * (PAYOUT_MULTIPLIER - 1)
        );

        if (betAmount >= MIN_MISSION_BET) {
          trackMission(io, userId, "coinflip_win");
        }

        recordLiveWin(io, {
          username: updatedUser.username,
          userId,
          game: "coinflip",
          multiplier: PAYOUT_MULTIPLIER,
          payout: betAmount * PAYOUT_MULTIPLIER,
        });

        io.to(userId.toString()).emit("userDataUpdated", {
          walletBalance: updatedUser.walletBalance,
          xp: updatedUser.xp,
          level: updatedUser.level,
        });
      } catch (err) {
        console.log(err);
      }
    }
  };

  const runRound = async () => {
    bettingOpen = false;
    io.emit("coinFlip:start");

    const result = crypto.randomInt(0, 2);

    setTimeout(async () => {
      io.emit("coinFlip:result", result);

      await calculatePayout(result);

      gameState = freshState();
      roundId += 1;
      io.emit("coinFlip:gameState", gameState);
      bettingOpen = true;

      setTimeout(runRound, 10000); // betting window before the next flip
    }, 5000);
  };

  // open an initial betting window, then start the first flip
  setTimeout(runRound, 10000);
};

module.exports = coinFlip;
