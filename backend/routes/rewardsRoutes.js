const { rewardsLimiter } = require("../middleware/rateLimits");
const express = require("express");
const router = express.Router();
const { isAuthenticated } = require("../middleware/authMiddleware");
const User = require("../models/User");
const {
  dayString,
  isYesterday,
  streakCycleDay,
  streakReward,
  pendingLevelReward,
  ensureDailyMissions,
  STREAK_REWARDS,
} = require("../utils/missions");
const { getReferralSummary, claimReferralMilestone } = require("../utils/referrals");

module.exports = (io) => {
  // -------------------------------------------------------------------------
  // GET /rewards/status
  // Everything the rewards page needs in one call. Also (re)assigns today's
  // missions if they haven't been rolled yet.
  // -------------------------------------------------------------------------
  router.get("/status", isAuthenticated, async (req, res) => {
    try {
      const user = await ensureDailyMissions(req.user._id);
      if (!user) return res.status(404).json({ message: "User not found" });

      const today = dayString();
      const lastClaimDay = user.lastStreakClaim ? dayString(user.lastStreakClaim) : null;
      const claimedToday = lastClaimDay === today;
      const continuesStreak = user.lastStreakClaim && isYesterday(user.lastStreakClaim);
      const nextStreakDay = claimedToday
        ? user.loginStreak
        : continuesStreak
          ? user.loginStreak + 1
          : 1;

      res.json({
        streak: {
          count: user.loginStreak,
          claimedToday,
          nextDay: nextStreakDay,
          cycleDay: streakCycleDay(nextStreakDay),
          nextReward: streakReward(nextStreakDay),
          rewards: STREAK_REWARDS,
        },
        missions: user.dailyMissions,
        levelRewards: {
          currentLevel: user.level,
          claimedUpTo: user.claimedLevelRewards,
          pendingAmount: pendingLevelReward(user.claimedLevelRewards, user.level),
        },
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  });

  // -------------------------------------------------------------------------
  // POST /rewards/streak/claim
  // One claim per day. Claiming on consecutive days grows the streak (rewards
  // cycle Day 1 -> Day 7 -> Day 1 while preserving total streak count).
  // -------------------------------------------------------------------------
  router.post("/streak/claim", isAuthenticated, rewardsLimiter, async (req, res) => {
    try {
      const user = req.user;
      const today = dayString();
      const lastClaimDay = user.lastStreakClaim ? dayString(user.lastStreakClaim) : null;

      if (lastClaimDay === today) {
        return res.status(400).json({ message: "Daily reward already claimed" });
      }

      const newStreak =
        user.lastStreakClaim && isYesterday(user.lastStreakClaim)
          ? user.loginStreak + 1
          : 1;
      const reward = streakReward(newStreak);

      // matching on the previous lastStreakClaim lets only one concurrent
      // request through, so the reward can't be claimed twice
      const updated = await User.findOneAndUpdate(
        { _id: user._id, lastStreakClaim: user.lastStreakClaim },
        {
          $set: { loginStreak: newStreak, lastStreakClaim: new Date() },
          $inc: { walletBalance: reward },
        },
        { new: true }
      );

      if (!updated) {
        return res.status(400).json({ message: "Daily reward already claimed" });
      }

      io.to(user._id.toString()).emit("userDataUpdated", {
        walletBalance: updated.walletBalance,
        xp: updated.xp,
        level: updated.level,
      });

      res.json({
        streak: newStreak,
        cycleDay: streakCycleDay(newStreak),
        reward,
        walletBalance: updated.walletBalance,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  });

  // -------------------------------------------------------------------------
  // POST /rewards/missions/claim  { key }
  // Claims a completed daily mission.
  // -------------------------------------------------------------------------
  router.post("/missions/claim", isAuthenticated, rewardsLimiter, async (req, res) => {
    try {
      const { key } = req.body;
      const user = await User.findById(req.user._id);
      if (!user) return res.status(404).json({ message: "User not found" });

      if (user.missionsDate !== dayString()) {
        return res.status(400).json({ message: "Missions expired, refresh the page" });
      }

      const mission = user.dailyMissions.find((m) => m.key === key);
      if (!mission) return res.status(404).json({ message: "Mission not found" });
      if (mission.claimed) return res.status(400).json({ message: "Already claimed" });
      if (mission.progress < mission.target) {
        return res.status(400).json({ message: "Mission not completed yet" });
      }

      // atomic: the arrayFilters condition (claimed=false, progress>=target)
      // ensures a concurrent duplicate request can't pay twice
      const updated = await User.findOneAndUpdate(
        {
          _id: user._id,
          missionsDate: dayString(),
          dailyMissions: { $elemMatch: { key, claimed: false } },
        },
        {
          $set: { "dailyMissions.$[m].claimed": true },
          $inc: { walletBalance: mission.reward },
        },
        {
          arrayFilters: [
            { "m.key": key, "m.claimed": false, "m.progress": { $gte: mission.target } },
          ],
          new: true,
        }
      );

      if (!updated) return res.status(400).json({ message: "Already claimed" });

      io.to(user._id.toString()).emit("userDataUpdated", {
        walletBalance: updated.walletBalance,
        xp: updated.xp,
        level: updated.level,
      });

      res.json({ key, reward: mission.reward, walletBalance: updated.walletBalance });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  });

  // -------------------------------------------------------------------------
  // POST /rewards/level/claim
  // Claims all pending level-up rewards at once.
  // -------------------------------------------------------------------------
  router.post("/level/claim", isAuthenticated, rewardsLimiter, async (req, res) => {
    try {
      const user = req.user;
      const claimedUpTo = user.claimedLevelRewards || 0;
      const amount = pendingLevelReward(claimedUpTo, user.level);

      if (amount <= 0) {
        return res.status(400).json({ message: "No level rewards to claim" });
      }

      // matching claimedLevelRewards makes the claim race-safe. Users created
      // before this feature don't have the field in their Mongo document, and
      // an equality match on 0 does NOT match a missing field — so when the
      // expected value is 0 we also accept "field absent".
      const raceGuard =
        claimedUpTo === 0
          ? { $or: [{ claimedLevelRewards: 0 }, { claimedLevelRewards: { $exists: false } }] }
          : { claimedLevelRewards: claimedUpTo };

      const updated = await User.findOneAndUpdate(
        { _id: user._id, ...raceGuard },
        {
          $set: { claimedLevelRewards: user.level },
          $inc: { walletBalance: amount },
        },
        { new: true }
      );

      if (!updated) {
        return res.status(400).json({ message: "No level rewards to claim" });
      }

      io.to(user._id.toString()).emit("userDataUpdated", {
        walletBalance: updated.walletBalance,
        xp: updated.xp,
        level: updated.level,
      });

      res.json({ reward: amount, claimedUpTo: user.level, walletBalance: updated.walletBalance });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  });

  // -------------------------------------------------------------------------
  // GET /rewards/referrals
  // Returns the player's "Legión de Gladiadores" invite link, milestones, and
  // recruited friends with their activation progress.
  // -------------------------------------------------------------------------
  router.get("/referrals", isAuthenticated, async (req, res) => {
    try {
      const summary = await getReferralSummary(req.user._id, io);
      if (!summary) return res.status(404).json({ message: "User not found" });
      res.json(summary);
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  });

  // -------------------------------------------------------------------------
  // POST /rewards/referrals/milestone { count }
  // Atomically claims a recruitment milestone (1, 3, 5, 10 active recruits).
  // -------------------------------------------------------------------------
  router.post("/referrals/milestone", isAuthenticated, rewardsLimiter, async (req, res) => {
    try {
      const result = await claimReferralMilestone(req.user._id, req.body?.count, io);
      res.status(result.status).json(result);
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  });

  return router;
};
