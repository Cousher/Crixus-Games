const mongoose = require("mongoose");

// Persistent escrow ledger for human chips seated at a Poker table.
// Protects player balances against process restarts / auto-deploys.
const PokerSessionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    unique: true,
    index: true,
  },
  tableId: {
    type: String,
    required: true,
  },
  chips: {
    type: Number,
    required: true,
    min: 0,
  },
  totalBoughtIn: {
    type: Number,
    required: true,
    min: 0,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("PokerSession", PokerSessionSchema);
