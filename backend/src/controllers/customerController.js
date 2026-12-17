const User = require('../models/User');
const Product = require('../models/Product');
const Coupon = require('../models/Coupon');
const Membership = require('../models/Membership');
const QuickOrder = require('../models/QuickOrder');
const { sendSuccess, sendError, presentUser } = require('../views/apiResponseView');
const { createLedgerEntry } = require('../services/paymentService');
const { PUBLIC_PRODUCT_FILTER, isProductPubliclyVisible, getActiveStoreIds } = require('../services/productVisibilityService');

async function addAddress(req, res, next) {
  try {
    const { label, recipientName, phone, line1, line2, landmark, city, state, pincode, deliveryInstructions, contactlessPreferred, lat, lng, isDefault } = req.body;
    const user = await User.findById(req.user._id);
    if (isDefault || user.addresses.length === 0) {
      user.addresses.forEach((a) => {
        a.isDefault = false;
      });
    }
    user.addresses.push({
      label: label || 'HOME',
      recipientName: recipientName || user.name,
      phone: phone || user.phone,
      line1,
      line2,
      landmark,
      city,
      state: state || 'Karnataka',
      pincode,
      deliveryInstructions,
      contactlessPreferred: Boolean(contactlessPreferred),
      location: { type: 'Point', coordinates: [Number(lng ?? 77.5946), Number(lat ?? 12.9716)] },
      isDefault: Boolean(isDefault || user.addresses.length === 0),
    });
    await user.save();
    return sendSuccess(res, { status: 201, message: 'Address saved', data: user.addresses });
  } catch (err) {
    return next(err);
  }
}

async function deleteAddress(req, res, next) {
  try {
    const user = await User.findById(req.user._id);
    user.addresses = user.addresses.filter((a) => String(a._id) !== req.params.addressId);
    if (user.addresses.length && !user.addresses.some((a) => a.isDefault)) {
      user.addresses[0].isDefault = true;
    }
    await user.save();
    return sendSuccess(res, { message: 'Address removed', data: user.addresses });
  } catch (err) {
    return next(err);
  }
}

async function toggleWishlist(req, res, next) {
  try {
    const { productId } = req.params;
    const user = await User.findById(req.user._id);
    const exists = user.wishlist.some((id) => String(id) === productId);
    if (exists) {
      user.wishlist = user.wishlist.filter((id) => String(id) !== productId);
    } else {
      const targetProd = await Product.findById(productId).populate('store', 'status isPaused');
      if (!isProductPubliclyVisible(targetProd, targetProd?.store)) {
        return sendError(res, { status: 404, message: 'Product not available for wishlist', code: 'PRODUCT_UNAVAILABLE' });
      }
      user.wishlist.push(productId);
    }
    await user.save();
    const activeStoreIds = await getActiveStoreIds();
    const populated = await Product.find({
      _id: { $in: user.wishlist },
      store: { $in: activeStoreIds },
      ...PUBLIC_PRODUCT_FILTER,
    }).populate('store', 'name slug');
    return sendSuccess(res, {
      message: exists ? 'Removed from wishlist' : 'Added to wishlist',
      data: { wishlistIds: user.wishlist, products: populated },
    });
  } catch (err) {
    return next(err);
  }
}

async function getWishlist(req, res, next) {
  try {
    const user = await User.findById(req.user._id).populate({
      path: 'wishlist',
      populate: { path: 'store', select: 'name deliveryTimeMinutes status isPaused' },
    });
    const visibleWishlist = (user.wishlist || []).filter((p) => isProductPubliclyVisible(p, p?.store));
    return sendSuccess(res, { data: visibleWishlist });
  } catch (err) {
    return next(err);
  }
}

async function getWalletAndLoyalty(req, res, next) {
  try {
    const user = await User.findById(req.user._id);
    const coupons = await Coupon.find({ isActive: true, validUntil: { $gt: new Date() } }).sort({ discountValue: -1 }).limit(10);
    const memberships = await Membership.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(5);
    return sendSuccess(res, {
      data: {
        walletBalance: user.walletBalance,
        loyaltyPoints: user.loyaltyPoints,
        loyaltyTier: user.loyaltyTier,
        referralCode: user.referralCode,
        membershipPlan: user.membershipPlan,
        membershipExpiresAt: user.membershipExpiresAt,
        coupons,
        memberships,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function topUpWallet(req, res, next) {
  try {
    const amount = Number(req.body.amount || 0);
    if (amount < 50 || amount > 25000) {
      return sendError(res, { status: 400, message: 'Top-up amount must be between ₹50 and ₹25,000', code: 'INVALID_AMOUNT' });
    }
    const user = await User.findByIdAndUpdate(req.user._id, { $inc: { walletBalance: amount } }, { new: true });
    await createLedgerEntry({
      customer: user._id,
      entryType: 'WALLET_CREDIT',
      direction: 'CREDIT',
      amount,
      description: 'Customer wallet top-up',
    });
    return sendSuccess(res, { message: `₹${amount} added to WayneMart Wallet`, data: { walletBalance: user.walletBalance } });
  } catch (err) {
    return next(err);
  }
}

async function redeemLoyaltyPoints(req, res, next) {
  try {
    const points = Number(req.body.points || 0);
    if (points < 50) {
      return sendError(res, { status: 400, message: 'Minimum 50 loyalty points required to redeem', code: 'MIN_POINTS' });
    }
    const user = await User.findOneAndUpdate(
      { _id: req.user._id, loyaltyPoints: { $gte: points } },
      { $inc: { loyaltyPoints: -points, walletBalance: Math.floor(points / 2) } },
      { new: true }
    );
    if (!user) {
      return sendError(res, { status: 400, message: 'Insufficient loyalty points', code: 'INSUFFICIENT_POINTS' });
    }
    return sendSuccess(res, {
      message: `Redeemed ${points} pts for ₹${Math.floor(points / 2)} wallet credit`,
      data: { loyaltyPoints: user.loyaltyPoints, walletBalance: user.walletBalance },
    });
  } catch (err) {
    return next(err);
  }
}

async function subscribeMembership(req, res, next) {
  try {
    const { plan } = req.body;
    const planConfig = {
      PREMIUM_MONTHLY: { price: 149, days: 30 },
      PREMIUM_ANNUAL: { price: 999, days: 365 },
      FREE: { price: 0, days: 0 },
    }[plan];

    if (!planConfig) {
      return sendError(res, { status: 400, message: 'Invalid membership plan', code: 'INVALID_PLAN' });
    }

    const expiresAt = plan === 'FREE' ? null : new Date(Date.now() + planConfig.days * 24 * 60 * 60 * 1000);
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { membershipPlan: plan, membershipExpiresAt: expiresAt } },
      { new: true }
    );

    if (plan !== 'FREE') {
      await Membership.create({
        user: user._id,
        plan,
        amountPaid: planConfig.price,
        status: 'ACTIVE',
        expiresAt,
        paymentId: `MEM-${Date.now()}`,
      });
    }

    return sendSuccess(res, {
      message: plan === 'FREE' ? 'Membership cancelled' : `Subscribed to ${plan}`,
      data: { user: presentUser(user) },
    });
  } catch (err) {
    return next(err);
  }
}

async function getRecommendations(req, res, next) {
  try {
    const activeStoreIds = await getActiveStoreIds();
    const pastOrders = await QuickOrder.find({ customer: req.user._id }).sort({ createdAt: -1 }).limit(10).lean();
    const purchasedIds = pastOrders.flatMap((o) => o.items.map((i) => i.product));

    const [frequentlyPurchased, trending] = await Promise.all([
      purchasedIds.length
        ? Product.find({
            _id: { $in: purchasedIds },
            store: { $in: activeStoreIds },
            ...PUBLIC_PRODUCT_FILTER,
          })
            .populate('store', 'name deliveryTimeMinutes')
            .limit(8)
        : [],
      Product.find({
        store: { $in: activeStoreIds },
        ...PUBLIC_PRODUCT_FILTER,
        isOutOfStock: false,
      })
        .sort({ totalSold: -1, ratingAverage: -1 })
        .populate('store', 'name deliveryTimeMinutes')
        .limit(12),
    ]);

    return sendSuccess(res, {
      data: {
        frequentlyPurchased,
        trending,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  addAddress,
  deleteAddress,
  toggleWishlist,
  getWishlist,
  getWalletAndLoyalty,
  topUpWallet,
  redeemLoyaltyPoints,
  subscribeMembership,
  getRecommendations,
};
