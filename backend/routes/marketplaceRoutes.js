const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const { isAuthenticated } = require("../middleware/authMiddleware");
const { marketplaceWriteLimiter, heavyReadLimiter } = require("../middleware/rateLimits");
const { ALLOWED_RARITIES, escapeRegex } = require("../utils/helpers");

const User = require("../models/User");
const Item = require("../models/Item");
const Case = require("../models/Case");
const Marketplace = require("../models/Marketplace");
const Notification = require("../models/Notification");

// Share of each sale that is destroyed (money sink against inflation)
const MARKET_FEE = 0.05;
const LOCK_STALE_MS = 30 * 1000; // stale 2-phase purchase locks auto-expire after 30s

// Anti-transfer price bands by rarity & parent case price: blocks alt-account
// currency laundering via overpriced Common/Rare items while keeping genuine
// trading flexible.
const RARITY_PRICE_BANDS = {
  "1": { minMult: 0.1, maxMult: 2, minFloor: 10, maxFloor: 500 },
  "2": { minMult: 0.3, maxMult: 8, minFloor: 25, maxFloor: 2500 },
  "3": { minMult: 1, maxMult: 35, minFloor: 100, maxFloor: 15000 },
  "4": { minMult: 4, maxMult: 150, minFloor: 500, maxFloor: 100000 },
  "5": { minMult: 10, maxMult: 2000, minFloor: 1500, maxFloor: 1000000 },
};

const getPriceBounds = (rarity, casePrice = 500) => {
  const band = RARITY_PRICE_BANDS[String(rarity)] || RARITY_PRICE_BANDS["1"];
  const base = Number.isFinite(casePrice) && casePrice > 0 ? casePrice : 500;
  const minPrice = Math.max(band.minFloor, Math.floor(base * band.minMult));
  const maxPrice = Math.min(1000000, Math.max(band.maxFloor, Math.floor(base * band.maxMult)));
  return { minPrice, maxPrice };
};

module.exports = (io) => {
  // Create new listing
  router.post("/", isAuthenticated, marketplaceWriteLimiter, async (req, res) => {
    try {
      const { item: uniqueId } = req.body;
      const numericPrice = Number(req.body.price);

      if (typeof uniqueId !== "string" || !uniqueId.trim()) {
        return res.status(400).json({ message: "Invalid item" });
      }

      // price must be a finite integer between 1 and 1,000,000
      if (!Number.isFinite(numericPrice) || !Number.isInteger(numericPrice) || numericPrice < 1 || numericPrice > 1000000) {
        return res.status(400).json({ message: "Invalid price" });
      }

      const price = numericPrice;
      const user = await User.findById(req.user._id);

      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      if (user.level < 5) {
        return res.status(400).json({ message: "You must be at least level 5 to sell items" });
      }

      // find the item in the inventory by uniqueId
      const inventoryItem = user.inventory.find(
        (item) => item.uniqueId === uniqueId
      );

      if (!inventoryItem) {
        return res.status(404).json({ message: "Item not found in inventory" });
      }

      // resolve the original item document (and its case) before touching anything
      const itemDocument = await Item.findById(inventoryItem._id);
      if (!itemDocument) {
        return res.status(404).json({ message: "Item not found" });
      }

      // Enforce rarity-based price band to prevent alt-account currency laundering
      const parentCase = itemDocument.case ? await Case.findById(itemDocument.case).select("price") : null;
      const { minPrice, maxPrice } = getPriceBounds(itemDocument.rarity, parentCase?.price);
      if (price < minPrice || price > maxPrice) {
        return res.status(400).json({
          message: `Price must be between $${minPrice} and $${maxPrice} for this rarity`,
          minPrice,
          maxPrice,
        });
      }

      // atomically remove exactly this item; if it's already gone, abort without listing
      const pull = await User.updateOne(
        { _id: user._id },
        { $pull: { inventory: { uniqueId } } }
      );
      if (pull.modifiedCount === 0) {
        return res.status(404).json({ message: "Item not found in inventory" });
      }

      const marketplaceItem = new Marketplace({
        sellerId: user._id,
        item: itemDocument._id,
        case: itemDocument.case,
        price,
        itemName: itemDocument.name,
        itemImage: itemDocument.image,
        rarity: itemDocument.rarity,
        uniqueId: inventoryItem.uniqueId,
      });

      try {
        await marketplaceItem.save();
      } catch (saveErr) {
        // Restore the item to the seller's inventory if persisting the listing fails
        await User.updateOne(
          { _id: user._id },
          {
            $push: {
              inventory: {
                _id: itemDocument._id,
                name: itemDocument.name,
                image: itemDocument.image,
                rarity: itemDocument.rarity,
                case: itemDocument.case,
                createdAt: inventoryItem.createdAt || new Date(),
                uniqueId: inventoryItem.uniqueId,
              },
            },
          }
        ).catch(() => {});
        throw saveErr;
      }

      res.json(marketplaceItem);
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Get all listings
  router.get("/", heavyReadLimiter, async (req, res) => {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));
      const skip = (page - 1) * limit;
      const { name, rarity } = req.query;

      let itemFilter = {};
      if (typeof name === "string" && name.trim()) {
        itemFilter.name = { $regex: new RegExp(escapeRegex(name.trim().slice(0, 64)), "i") };
      }
      if (typeof rarity === "string" && ALLOWED_RARITIES.has(rarity)) {
        itemFilter.rarity = rarity;
      }

      const items = await Item.find(itemFilter).exec();
      const totalItemsCount = await Item.countDocuments(itemFilter);

      const itemIds = items.map(item => item._id);
      const marketplaceData = await Marketplace.aggregate([
        { $match: { item: { $in: itemIds } } },
        {
          $group: {
            _id: "$item",
            cheapestPrice: { $min: "$price" },
            totalListings: { $sum: 1 },
            mostRecent: { $max: "$createdAt" }
          }
        }
      ]);

      const itemsWithMarketplaceData = items.map(item => {
        const marketplaceItem = marketplaceData.find(md => md._id.toString() === item._id.toString());
        return {
          ...item.toObject(),
          cheapestPrice: marketplaceItem ? marketplaceItem.cheapestPrice : null,
          totalListings: marketplaceItem ? marketplaceItem.totalListings : 0,
          mostRecent: marketplaceItem ? marketplaceItem.mostRecent : new Date(0)
        };
      });

      const itemsWithListings = itemsWithMarketplaceData.filter(item => item.totalListings > 0);
      const itemsWithoutListings = itemsWithMarketplaceData.filter(item => item.totalListings === 0);

      itemsWithListings.sort((a, b) => {
        return new Date(b.mostRecent) - new Date(a.mostRecent);
      });

      const sortedItems = [...itemsWithListings, ...itemsWithoutListings];

      const paginatedItems = sortedItems.slice(skip, skip + limit);

      res.json({
        totalPages: Math.ceil(totalItemsCount / limit),
        currentPage: page,
        items: paginatedItems,
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Get listings for a specific item
  router.get("/item/:itemId", async (req, res) => {
    try {
      const { itemId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(itemId)) {
        return res.status(404).json({ message: "Item not found" });
      }
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));
      const skip = (page - 1) * limit;

      const total = await Marketplace.countDocuments({ item: itemId });
      const items = await Marketplace.find({ item: itemId })
        .populate("sellerId", "username")
        .populate("item")
        .sort({ price: 1 })
        .skip(skip)
        .limit(limit);

      res.json({
        totalPages: Math.ceil(total / limit),
        currentPage: page,
        items,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Delete listing
  router.delete("/:id", isAuthenticated, marketplaceWriteLimiter, async (req, res) => {
    try {
      const listingId = String(req.params.id);
      const staleCutoff = new Date(Date.now() - LOCK_STALE_MS);
      // Atomically remove only if it belongs to this seller and is not locked by an active purchase
      const item = await Marketplace.findOneAndDelete({
        uniqueId: listingId,
        sellerId: req.user._id,
        $or: [
          { lockedAt: null },
          { lockedAt: { $exists: false } },
          { lockedAt: { $lte: staleCutoff } },
        ],
      });

      if (!item) {
        return res.status(404).json({ message: "Item not found" });
      }

      // Give the item back to the seller's inventory; if DB write fails, recreate listing
      try {
        await User.updateOne(
          { _id: req.user._id },
          {
            $push: {
              inventory: {
                _id: item.item,
                name: item.itemName,
                image: item.itemImage,
                rarity: item.rarity,
                case: item.case,
                createdAt: new Date(), // acquired now, so it sorts as newest
                uniqueId: item.uniqueId,
              },
            },
          }
        );
      } catch (restoreErr) {
        await Marketplace.create({
          sellerId: item.sellerId,
          item: item.item,
          case: item.case,
          uniqueId: item.uniqueId,
          price: item.price,
          itemName: item.itemName,
          itemImage: item.itemImage,
          rarity: item.rarity,
        }).catch(() => {});
        throw restoreErr;
      }

      res.json({ message: "Item removed" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Buy an item (2-phase atomic lock so failed/interrupted debits never destroy the listing)
  router.post("/buy/:id", isAuthenticated, marketplaceWriteLimiter, async (req, res) => {
    try {
      const buyerId = req.user._id;
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(404).json({ message: "Item not found" });
      }

      const listing = await Marketplace.findById(req.params.id);

      if (!listing) {
        return res.status(404).json({ message: "Item not found" });
      }

      if (req.user.level < 10) {
        return res.status(400).json({ message: "You must be at least level 10 to buy items" });
      }

      if (listing.sellerId.toString() === buyerId.toString()) {
        return res.status(400).json({ message: "You can't buy your own listing" });
      }

      // Phase 1: Atomically lock the listing so two concurrent buyers cannot both claim it
      const now = new Date();
      const staleCutoff = new Date(now.getTime() - LOCK_STALE_MS);
      const claimed = await Marketplace.findOneAndUpdate(
        {
          _id: listing._id,
          sellerId: { $ne: buyerId },
          $or: [
            { lockedAt: null },
            { lockedAt: { $exists: false } },
            { lockedAt: { $lte: staleCutoff } },
          ],
        },
        { $set: { lockedAt: now, pendingBuyerId: buyerId } },
        { new: true }
      );
      if (!claimed) {
        return res.status(404).json({ message: "Item no longer available" });
      }

      const inventoryItem = {
        _id: claimed.item,
        name: claimed.itemName,
        image: claimed.itemImage,
        rarity: claimed.rarity,
        case: claimed.case,
        createdAt: new Date(), // acquired now, so it sorts as newest
        uniqueId: claimed.uniqueId,
      };

      // Phase 2: Atomically debit buyer and grant item only if balance covers price
      let updatedBuyer = null;
      try {
        updatedBuyer = await User.findOneAndUpdate(
          { _id: buyerId, walletBalance: { $gte: claimed.price } },
          { $inc: { walletBalance: -claimed.price }, $push: { inventory: inventoryItem } },
          { new: true }
        );
      } catch (debitErr) {
        await Marketplace.updateOne(
          { _id: claimed._id, pendingBuyerId: buyerId },
          { $set: { lockedAt: null, pendingBuyerId: null } }
        ).catch(() => {});
        throw debitErr;
      }

      if (!updatedBuyer) {
        // Payment failed: cleanly release the lock without destroying the listing
        await Marketplace.updateOne(
          { _id: claimed._id, pendingBuyerId: buyerId },
          { $set: { lockedAt: null, pendingBuyerId: null } }
        );
        return res.status(400).json({ message: "Insufficient balance" });
      }

      // Phase 3: Remove the finalized listing and credit seller minus market fee
      await Marketplace.deleteOne({ _id: claimed._id, pendingBuyerId: buyerId });

      // pay the seller minus the market fee. The fee is not credited to anyone:
      // it's burned, acting as a money sink that keeps the economy from inflating.
      const sellerPayout = Math.floor(claimed.price * (1 - MARKET_FEE) * 100) / 100;
      const seller = await User.findByIdAndUpdate(
        claimed.sellerId,
        { $inc: { walletBalance: sellerPayout } },
        { new: true }
      );

      res.json({ message: "Item purchased" });

      // notify the seller after responding; failures here must not re-send headers
      try {
        if (seller) {
          const soldMessage = `Your ${claimed.itemName} has been sold for $${claimed.price} (you received $${sellerPayout} after the ${MARKET_FEE * 100}% market fee)`;
          const newNotification = new Notification({
            senderId: buyerId,
            receiverId: seller._id,
            type: 'message',
            title: 'Item Sold',
            content: soldMessage,
          });
          await newNotification.save();

          io.to(seller._id.toString()).emit("newNotification", {
            message: soldMessage
          });

          io.to(seller._id.toString()).emit('userDataUpdated', {
            walletBalance: seller.walletBalance,
            xp: seller.xp,
            level: seller.level,
          });
        }
      } catch (notifyErr) {
        console.error(notifyErr);
      }
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  return router;
};

module.exports.getPriceBounds = getPriceBounds;
