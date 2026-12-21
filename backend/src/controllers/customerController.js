const User = require('../models/User');
const Product = require('../models/Product');
const Coupon = require('../models/Coupon');
const Membership = require('../models/Membership');
const QuickOrder = require('../models/QuickOrder');
const { sendSuccess, sendError, presentUser } = require('../views/apiResponseView');
const { createLedgerEntry } = require('../services/paymentService');
const { PUBLIC_PRODUCT_FILTER, isProductPubliclyVisible, addProductAvailability, getPublicStoreIds } = require('../services/productVisibilityService');
const {
  buildStructuredAddress,
  normalizePhoneNumber,
  parseOptionalCoordinates,
} = require('../services/addressValidationService');
const { findCityForCoordinates } = require('../services/cityLaunchService');

async function addAddress(req, res, next) {
  try {
    const {
      label,
      recipientName,
      fullName,
      phone,
      deliveryInstructions,
      contactlessPreferred,
      lat,
      lng,
      isDefault,
    } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) return sendError(res, { status: 404, message: 'User not found', code: 'USER_NOT_FOUND' });

    const structured = buildStructuredAddress(req.body, { isStore: false });
    const resolvedName = String(fullName || recipientName || user.name || '').trim();
    if (!resolvedName || resolvedName.length < 2) {
      return sendError(res, { status: 400, message: 'Recipient full name is required', code: 'INVALID_NAME' });
    }
    const resolvedPhone = normalizePhoneNumber(phone || user.phone, { required: true });
    const validCoords = parseOptionalCoordinates(lat, lng);
    if (validCoords) {
      const detectedCity = await findCityForCoordinates(validCoords);
      if (detectedCity) {
        structured.city = detectedCity.city;
        structured.state = detectedCity.state;
      }
    }

    const markDefault = Boolean(isDefault);
    if (markDefault) {
      user.addresses.forEach((a) => {
        a.isDefault = false;
      });
    }

    user.addresses.push({
      label: ['HOME', 'WORK', 'OTHER'].includes(String(label || '').toUpperCase()) ? String(label).toUpperCase() : 'HOME',
      recipientName: resolvedName,
      phone: resolvedPhone,
      ...structured,
      deliveryInstructions: String(deliveryInstructions || '').trim(),
      contactlessPreferred: Boolean(contactlessPreferred),
      ...(validCoords ? { location: { type: 'Point', coordinates: validCoords } } : {}),
      isDefault: markDefault,
    });
    await user.save();
    return sendSuccess(res, { status: 201, message: 'Address saved', data: user.addresses });
  } catch (err) {
    return next(err);
  }
}

async function editAddress(req, res, next) {
  try {
    const user = await User.findById(req.user._id);
    const addr = user?.addresses?.id(req.params.addressId);
    if (!addr) {
      return sendError(res, { status: 404, message: 'Address not found', code: 'ADDRESS_NOT_FOUND' });
    }

    const {
      label,
      recipientName,
      fullName,
      phone,
      deliveryInstructions,
      contactlessPreferred,
      lat,
      lng,
      clearCoordinates,
      isDefault,
    } = req.body;

    const merged = {
      houseNumber: req.body.houseNumber ?? addr.houseNumber,
      street: req.body.street ?? addr.street,
      area: req.body.area ?? addr.area,
      landmark: req.body.landmark ?? addr.landmark,
      city: req.body.city ?? addr.city,
      state: req.body.state ?? addr.state,
      pincode: req.body.pincode ?? addr.pincode,
      line1: req.body.line1 ?? ([req.body.houseNumber ?? addr.houseNumber, req.body.street ?? addr.street, req.body.area ?? addr.area].filter(Boolean).join(', ') || addr.line1),
      line2: req.body.line2 ?? addr.line2,
    };
    const structured = buildStructuredAddress(merged, { isStore: false });
    const resolvedName = String(fullName || recipientName || addr.recipientName || user.name || '').trim();
    if (!resolvedName || resolvedName.length < 2) {
      return sendError(res, { status: 400, message: 'Recipient full name is required', code: 'INVALID_NAME' });
    }
    const resolvedPhone = normalizePhoneNumber(phone ?? addr.phone ?? user.phone, { required: true });

    if (label && ['HOME', 'WORK', 'OTHER'].includes(String(label).toUpperCase())) {
      addr.label = String(label).toUpperCase();
    }
    addr.recipientName = resolvedName;
    addr.phone = resolvedPhone;
    Object.assign(addr, structured);
    if (deliveryInstructions !== undefined) addr.deliveryInstructions = String(deliveryInstructions || '').trim();
    if (contactlessPreferred !== undefined) addr.contactlessPreferred = Boolean(contactlessPreferred);

    if (clearCoordinates) {
      addr.location = undefined;
    } else if (lat !== undefined || lng !== undefined) {
      const validCoords = parseOptionalCoordinates(lat, lng);
      addr.location = validCoords ? { type: 'Point', coordinates: validCoords } : undefined;
      if (validCoords) {
        const detectedCity = await findCityForCoordinates(validCoords);
        if (detectedCity) {
          addr.city = detectedCity.city;
          addr.state = detectedCity.state;
        }
      }
    }

    if (isDefault === true) {
      user.addresses.forEach((a) => {
        a.isDefault = String(a._id) === String(addr._id);
      });
    } else if (isDefault === false) {
      addr.isDefault = false;
    }

    await user.save();
    return sendSuccess(res, { message: 'Address updated', data: user.addresses });
  } catch (err) {
    return next(err);
  }
}

async function setDefaultAddress(req, res, next) {
  try {
    const user = await User.findById(req.user._id);
    const addr = user?.addresses?.id(req.params.addressId);
    if (!addr) {
      return sendError(res, { status: 404, message: 'Address not found', code: 'ADDRESS_NOT_FOUND' });
    }
    user.addresses.forEach((a) => {
      a.isDefault = String(a._id) === String(addr._id);
    });
    await user.save();
    return sendSuccess(res, { message: 'Default delivery address updated', data: user.addresses });
  } catch (err) {
    return next(err);
  }
}

async function deleteAddress(req, res, next) {
  try {
    const user = await User.findById(req.user._id);
    const exists = user?.addresses?.id(req.params.addressId);
    if (!exists) {
      return sendError(res, { status: 404, message: 'Address not found', code: 'ADDRESS_NOT_FOUND' });
    }
    user.addresses = user.addresses.filter((a) => String(a._id) !== req.params.addressId);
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
      const targetProd = await Product.findById(productId).populate({ path: 'store', select: 'status isPaused owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } });
      if (!isProductPubliclyVisible(targetProd, targetProd?.store)) {
        return sendError(res, { status: 404, message: 'Product not available for wishlist', code: 'PRODUCT_UNAVAILABLE' });
      }
      user.wishlist.push(productId);
    }
    await user.save();
    const publicStoreIds = await getPublicStoreIds();
    const populated = await Product.find({
      _id: { $in: user.wishlist },
      store: { $in: publicStoreIds },
      ...PUBLIC_PRODUCT_FILTER,
    }).populate({ path: 'store', select: 'name slug status isPaused owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } });
    return sendSuccess(res, {
      message: exists ? 'Removed from wishlist' : 'Added to wishlist',
      data: { wishlistIds: user.wishlist, products: populated.map((product) => addProductAvailability(product, product.store)) },
    });
  } catch (err) {
    return next(err);
  }
}

async function getWishlist(req, res, next) {
  try {
    const user = await User.findById(req.user._id)
      .select('wishlist')
      .populate({
        path: 'wishlist',
        populate: { path: 'store', select: 'name deliveryTimeMinutes status isPaused owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } },
      })
      .lean();
    const visibleWishlist = (user?.wishlist || [])
      .filter((p) => isProductPubliclyVisible(p, p?.store))
      .map((product) => addProductAvailability(product, product.store));
    return sendSuccess(res, { data: visibleWishlist });
  } catch (err) {
    return next(err);
  }
}

async function getWalletAndLoyalty(req, res, next) {
  try {
    const [user, coupons, memberships] = await Promise.all([
      User.findById(req.user._id)
        .select('walletBalance loyaltyPoints loyaltyTier referralCode membershipPlan membershipExpiresAt')
        .lean(),
      Coupon.find({ isActive: true, validUntil: { $gt: new Date() } }).sort({ discountValue: -1 }).limit(10).lean(),
      Membership.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(5).lean(),
    ]);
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
    const [activeStoreIds, pastOrders] = await Promise.all([
      getPublicStoreIds(),
      QuickOrder.find({ customer: req.user._id }).select('items.product').sort({ createdAt: -1 }).limit(10).lean(),
    ]);
    const purchasedIds = pastOrders.flatMap((o) => o.items.map((i) => i.product));

    const [frequentlyPurchased, trending] = await Promise.all([
      purchasedIds.length
        ? Product.find({
            _id: { $in: purchasedIds },
            store: { $in: activeStoreIds },
            ...PUBLIC_PRODUCT_FILTER,
          })
            .select('name brand sku category unitLabel images sellingPrice mrp discountPercent availableStock isAvailable approvalStatus publicationStatus isPublished store ratingAverage ratingCount')
            .populate({ path: 'store', select: 'name deliveryTimeMinutes status isPaused owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } })
            .limit(8)
            .lean()
        : [],
      Product.find({
        store: { $in: activeStoreIds },
        ...PUBLIC_PRODUCT_FILTER,
      })
        .select('name brand sku category unitLabel images sellingPrice mrp discountPercent availableStock isAvailable approvalStatus publicationStatus isPublished store ratingAverage ratingCount')
        .sort({ totalSold: -1, ratingAverage: -1 })
        .populate({ path: 'store', select: 'name deliveryTimeMinutes status isPaused owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } })
        .limit(12)
        .lean(),
    ]);

    return sendSuccess(res, {
      data: {
        frequentlyPurchased: frequentlyPurchased.map((product) => addProductAvailability(product, product.store)),
        trending: trending.map((product) => addProductAvailability(product, product.store)),
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  addAddress,
  editAddress,
  setDefaultAddress,
  deleteAddress,
  toggleWishlist,
  getWishlist,
  getWalletAndLoyalty,
  topUpWallet,
  redeemLoyaltyPoints,
  subscribeMembership,
  getRecommendations,
};
