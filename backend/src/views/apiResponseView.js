/**
 * Standardized MVC JSON View Presenters.
 * Enforces field-level privacy and role-based redaction before serialization.
 */

function sendSuccess(res, { status = 200, message = 'Success', data = null, meta = undefined } = {}) {
  const payload = { success: true, message, data };
  if (meta !== undefined) payload.meta = meta;
  return res.status(status).json(payload);
}

function sendError(res, { status = 500, message = 'Internal server error', code = 'SERVER_ERROR', errors = undefined } = {}) {
  const payload = { success: false, message, code };
  if (errors !== undefined) payload.errors = errors;
  return res.status(status).json(payload);
}

function presentUser(userDoc) {
  if (!userDoc) return null;
  const u = userDoc.toObject ? userDoc.toObject() : userDoc;
  return {
    id: u._id,
    name: u.name,
    email: u.email,
    phone: u.phone || '',
    avatar: u.avatar || '',
    role: u.role,
    sellerApprovalStatus: u.sellerApprovalStatus,
    sellerApprovalReason: u.sellerApprovalReason || '',
    customPermissions: u.customPermissions || [],
    isActive: u.isActive,
    walletBalance: u.walletBalance || 0,
    loyaltyPoints: u.loyaltyPoints || 0,
    loyaltyTier: u.loyaltyTier || 'BRONZE',
    referralCode: u.referralCode || '',
    membershipPlan: u.membershipPlan || 'FREE',
    membershipExpiresAt: u.membershipExpiresAt || null,
    addresses: u.addresses || [],
    wishlist: u.wishlist || [],
    notificationPreferences: u.notificationPreferences || {},
    createdAt: u.createdAt,
  };
}

function maskPhone(phone = '') {
  if (!phone || phone.length < 4) return '******';
  return `${phone.slice(0, 2)}******${phone.slice(-2)}`;
}

function presentOrderForRole(orderDoc, viewerRole) {
  const o = orderDoc.toObject ? orderDoc.toObject() : { ...orderDoc };
  const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'OPS_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_ADMIN'].includes(viewerRole);
  delete o.pickupOtpHash;
  delete o.deliveryOtpHash;

  if (viewerRole === 'SELLER' || viewerRole === 'SELLER_STAFF') {
    // Sellers receive masked customer phone and need item/prep details; hide internal platform margin breakdown if desired
    if (o.deliveryAddress) {
      o.deliveryAddress = {
        ...o.deliveryAddress,
        phone: maskPhone(o.deliveryAddress.phone),
      };
    }
    delete o.deliveryOtp;
  } else if (viewerRole === 'DELIVERY_PARTNER') {
    // Delivery partners only get delivery details needed to fulfil the drop, no pickup/delivery OTP plaintext reveal prematurely
    if (o.status !== 'OUT_FOR_DELIVERY' && o.status !== 'PICKED_UP') {
      // Mask full street phone until picked up
      if (o.deliveryAddress) {
        o.deliveryAddress = {
          ...o.deliveryAddress,
          phone: maskPhone(o.deliveryAddress.phone),
        };
      }
    }
    // Never expose plaintext deliveryOtp to the delivery partner; partner must enter customer's OTP to verify!
    delete o.deliveryOtp;
  } else if (viewerRole === 'CUSTOMER') {
    // Customer receives deliveryOtp to share with rider, but doesn't need seller internal pickupOtp
    delete o.pickupOtp;
    if (o.deliveryPartner && typeof o.deliveryPartner === 'object') {
      o.deliveryPartner = {
        _id: o.deliveryPartner._id,
        fullName: o.deliveryPartner.fullName,
        vehicleType: o.deliveryPartner.vehicleType,
        vehicleNumber: o.deliveryPartner.vehicleNumber,
        currentLocation: o.deliveryPartner.currentLocation,
        metrics: { ratingAverage: o.deliveryPartner.metrics?.ratingAverage || 4.8 },
        phone: maskPhone(o.deliveryPartner.phone),
      };
    }
  } else if (!isAdmin) {
    delete o.pickupOtp;
    delete o.deliveryOtp;
  }

  return o;
}

module.exports = {
  sendSuccess,
  sendError,
  presentUser,
  presentOrderForRole,
  maskPhone,
};
