const { randomUUID } = require("crypto");
const mongoose = require("mongoose");

const UserSchema = new mongoose.Schema({
  googleId: {
    type: String,
  },
  username: {
    type: String,
    required: true,
    unique: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
  },
  password: {
    type: String,
  },
  walletBalance: {
    type: Number,
    default: 200,
  },
  inventory: [
    {
      uniqueId: {
        type: String,
        default: () => randomUUID(),
      },
      _id: mongoose.Schema.Types.ObjectId,
      name: String,
      image: String,
      rarity: String,
      case: mongoose.Schema.Types.ObjectId,
      createdAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],
  fixedItem: {
    name: String,
    image: String,
    rarity: String,
    description: String,
  },
  friends: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  ],
  friendRequests: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  ],
  xp: {
    type: Number,
    default: 0,
  },
  level: {
    type: Number,
    default: 0,
  },
  profilePicture: {
    type: String,
    default: "", // default "" to a default image URL
  },
  isAdmin: {
    type: Boolean,
    default: false,
  },
  nextBonus: {
    type: Date,
    default: () => Date.now() - 86400000 // now - 24 hours
  },
  bonusAmount: {
    type: Number,
    default: 500, // initial welcome bonus (total start: $200 wallet + $500 bonus)
  },
  // --- daily bonus faucet cap (UTC-3 day string + count claimed today) ---
  bonusClaimsDate: {
    type: String,
    default: "",
  },
  bonusClaimsToday: {
    type: Number,
    default: 0,
  },
  weeklyWinnings: {
    type: Number,
    default: 0,
  },
  league: {
    type: String,
    enum: ["bronze", "silver", "gold", "legion", "emperor"],
    default: "bronze",
  },
  lastWinningsUpdate: {
    type: Date,
    default: Date.now,
  },
  // --- daily login streak ---
  loginStreak: {
    type: Number,
    default: 0,
  },
  lastStreakClaim: {
    type: Date,
    default: null,
  },
  // --- daily missions (rolled once per day, see utils/missions.js) ---
  missionsDate: {
    type: String, // "YYYY-MM-DD" in UTC-3
    default: "",
  },
  dailyMissions: [
    {
      key: String,
      target: Number,
      progress: { type: Number, default: 0 },
      reward: Number,
      claimed: { type: Boolean, default: false },
    },
  ],
  // --- level-up rewards: highest level already claimed ---
  claimedLevelRewards: {
    type: Number,
    default: 0,
  },
  // --- referral system ("Legión de Gladiadores") ---
  referredBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  referralIpHash: {
    type: String,
    default: "",
  },
  referralJoinedAt: {
    type: Date,
    default: null,
  },
  referralRewardClaimed: {
    type: Boolean,
    default: false,
  },
  referralMilestoneAwardedToReferrer: {
    type: Boolean,
    default: false,
  },
  activeReferralsCount: {
    type: Number,
    default: 0,
  },
  referralEarningsTotal: {
    type: Number,
    default: 0,
  },
  referralMilestonesClaimed: {
    type: [Number],
    default: [],
  },
  // --- session revocation counter (incremented on logout / password change) ---
  tokenVersion: {
    type: Number,
    default: 0,
  },
  // --- private CBU/CVU transfer alias (visible only to owner and admins) ---
  transferAlias: {
    type: String,
    default: "",
  },
});

// Compound indexes for leaderboards, league settlement, and referral anti-smurf queries
UserSchema.index({ league: 1, weeklyWinnings: -1 });
UserSchema.index({ weeklyWinnings: -1 });
UserSchema.index({ referredBy: 1 });
UserSchema.index({ referralIpHash: 1, referralJoinedAt: 1 });

module.exports = mongoose.model("User", UserSchema);
