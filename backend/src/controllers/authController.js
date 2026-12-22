const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Store = require('../models/Store');
const DeliveryPartner = require('../models/DeliveryPartner');
const RefreshToken = require('../models/RefreshToken');
const QuickOrder = require('../models/QuickOrder');
const { sendSuccess, sendError, presentUser } = require('../views/apiResponseView');
const { recordAudit } = require('../services/auditService');
const { sendNotification } = require('../services/notificationService');
const {
  buildStructuredAddress,
  normalizePhoneNumber,
  parseOptionalCoordinates,
} = require('../services/addressValidationService');
const {
  validateLiveGpsInput,
  applyPartnerGpsReading,
} = require('../services/gpsTelemetryHelper');

const REFRESH_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function getRefreshCookieName(req) {
  const portal = String(req?.headers?.['x-portal'] || req?.body?.portal || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  if (['customer', 'seller', 'delivery', 'admin', 'super-admin'].includes(portal)) {
    return `wm_refresh_${portal}`;
  }
  return 'wm_refresh_token';
}

function getRefreshCookieOptions() {
  const isProd = env.nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/api/v1/auth',
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
  };
}

function setRefreshCookie(res, req, rawRefresh) {
  const opts = getRefreshCookieOptions();
  res.cookie(getRefreshCookieName(req), rawRefresh, opts);
  res.cookie('wm_refresh_token', rawRefresh, opts);
}

function clearRefreshCookie(res, req) {
  const opts = getRefreshCookieOptions();
  const clearOpts = {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    path: opts.path,
  };
  res.clearCookie(getRefreshCookieName(req), clearOpts);
  res.clearCookie('wm_refresh_token', clearOpts);
}

function extractRefreshToken(req) {
  const cookieName = getRefreshCookieName(req);
  return (
    req.body?.refreshToken ||
    req.cookies?.[cookieName] ||
    req.cookies?.wm_refresh_token ||
    ''
  );
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function issueAuthTokens(user, req) {
  const accessToken = jwt.sign(
    { sub: String(user._id), role: user.role, email: user.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

  const rawRefresh = crypto.randomBytes(40).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(rawRefresh),
    userAgent: req.headers['user-agent'] || '',
    ipAddress: req.ip || '',
    deviceLabel: req.body?.deviceLabel || 'Web Session',
    expiresAt,
  });

  return { accessToken, refreshToken: rawRefresh };
}

async function register(req, res, next) {
  try {
    const { name, email, phone, password, role, referralCode } = req.body;
    if (role && role !== 'CUSTOMER') {
      return sendError(res, {
        status: 403,
        message: 'Public registration creates Customer accounts only. Use Seller onboarding or Admin provisioning for other roles.',
        code: 'PUBLIC_ROLE_RESTRICTED',
      });
    }

    const cleanPhone = phone && String(phone).trim() ? String(phone).trim() : undefined;
    const existing = await User.findOne({
      $or: [{ email: email.toLowerCase() }, ...(cleanPhone ? [{ phone: cleanPhone }] : [])],
    });
    if (existing) {
      return sendError(res, { status: 409, message: 'Email or mobile number already registered', code: 'ACCOUNT_EXISTS' });
    }

    let referredBy = null;
    if (referralCode) {
      const referrer = await User.findOne({ referralCode: referralCode.toUpperCase() });
      if (referrer) {
        referredBy = referrer._id;
        referrer.walletBalance += 50;
        referrer.loyaltyPoints += 100;
        await referrer.save();
      }
    }

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      password,
      role: 'CUSTOMER',
      referredBy,
      walletBalance: referredBy ? 50 : 0,
      loyaltyPoints: referredBy ? 50 : 25,
      lastLoginAt: new Date(),
    });

    const tokens = await issueAuthTokens(user, req);
    setRefreshCookie(res, req, tokens.refreshToken);

    await recordAudit({
      actor: user._id,
      actorRole: user.role,
      action: 'USER_REGISTERED',
      resourceType: 'User',
      resourceId: user._id,
      ipAddress: req.ip,
    });

    sendNotification({
      recipientId: user._id,
      eventType: 'WELCOME_REGISTRATION',
      title: 'Welcome to WayneMart Quick Commerce',
      body: `Hi ${user.name}, your account is active${referredBy ? ' with ₹50 referral bonus!' : '.'}`,
    }).catch(() => {});

    return sendSuccess(res, {
      status: 201,
      message: 'Customer account registered successfully',
      data: { user: presentUser(user), ...tokens },
    });
  } catch (err) {
    return next(err);
  }
}

async function registerSeller(req, res, next) {
  try {
    const {
      name,
      email,
      phone,
      password,
      storeName,
      storeCategory = 'Multi-Category',
      address,
      lat,
      lng,
      documents = {},
      bankDetails,
    } = req.body;

    const cleanPhone = String(phone || '').trim();
    if (!storeName || !address || lat === undefined || lng === undefined) {
      return sendError(res, { status: 400, message: 'Store name, complete address, and actual store GPS pin are required for seller registration.', code: 'SELLER_STORE_DETAILS_REQUIRED' });
    }
    if (!(req.files?.identityDocument || []).length || !(req.files?.businessDocument || []).length) {
      return sendError(res, { status: 400, message: 'Upload both identity and business registration documents.', code: 'SELLER_DOCUMENTS_REQUIRED' });
    }
    const existing = await User.findOne({
      $or: [{ email: email.toLowerCase().trim() }, ...(cleanPhone ? [{ phone: cleanPhone }] : [])],
    });
    if (existing) {
      return sendError(res, {
        status: 409,
        message: 'Email or mobile already registered. Please sign in and register your store from Seller Console.',
        code: 'ACCOUNT_EXISTS',
      });
    }

    let validatedStoreInputs = null;
    if (storeName && String(storeName).trim()) {
      validatedStoreInputs = {
        cleanStoreName: String(storeName).trim(),
        validatedPhone: normalizePhoneNumber(cleanPhone, { required: true }),
        validatedAddress: buildStructuredAddress(address, { isStore: true }),
        validCoords: parseOptionalCoordinates(lat, lng),
      };
    }

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      phone: cleanPhone,
      password,
      role: 'SELLER',
      sellerApprovalStatus: 'PENDING_APPROVAL',
      sellerApprovalReason: '',
      lastLoginAt: new Date(),
    });

    let store = null;
    if (validatedStoreInputs) {
      const { cleanStoreName, validatedPhone, validatedAddress, validCoords } = validatedStoreInputs;

      const slugBase = cleanStoreName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const slug = `${slugBase || 'store'}-${Date.now().toString().slice(-4)}`;
      const acct = bankDetails?.accountNumber || '';
      store = await Store.create({
        owner: user._id,
        branchCode: `BR-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
        storeType: 'SELLER_STORE',
        name: cleanStoreName,
        slug,
        storeCategory,
        ownerDetails: {
          fullName: user.name,
          phone: validatedPhone,
          email: user.email,
          mobileVerified: true,
          emailVerified: true,
        },
        address: validatedAddress,
        addressVerified: false,
        ...(validCoords ? { location: { type: 'Point', coordinates: validCoords } } : {}),
        documents: {
          // Keep applicant supplied document metadata, but never accept externally
          // supplied document URLs as proof. Only private uploaded files are reviewable.
          ...documents,
          documentUrls: [
            ...(req.files?.identityDocument || []).map((file) => ({ name: 'Identity Document', url: file.filename })),
            ...(req.files?.businessDocument || []).map((file) => ({ name: 'Business Registration Document', url: file.filename })),
          ],
        },
        bankDetails: {
          accountHolder: bankDetails?.accountHolder || user.name,
          accountNumberMasked: acct.length > 4 ? `XXXX${acct.slice(-4)}` : 'XXXX0000',
          accountNumberEncrypted: acct,
          ifscCode: bankDetails?.ifscCode || '',
          upiId: bankDetails?.upiId || '',
        },
        status: 'PENDING_APPROVAL',
      });
      store.documents.documentUrls = store.documents.documentUrls.map((doc) => ({
        name: doc.name,
        verified: doc.verified,
        url: `/admin/sellers/${store._id}/documents/${doc.url}`,
      }));
      await store.save();
    }

    const tokens = await issueAuthTokens(user, req);
    setRefreshCookie(res, req, tokens.refreshToken);

    await recordAudit({
      actor: user._id,
      actorRole: 'SELLER',
      action: 'SELLER_REGISTERED',
      resourceType: 'User',
      resourceId: user._id,
      details: { storeId: store?._id || null, storeStatus: store?.status || null },
      ipAddress: req.ip,
    });

    return sendSuccess(res, {
      status: 201,
      message: store
        ? 'Seller & Store registered! Awaiting Admin approval before going live.'
        : 'Seller account created! Submit your store application to go live.',
      data: { user: presentUser(user), store, ...tokens },
    });
  } catch (err) {
    if (err.code === 11000) return sendError(res, { status: 409, message: 'Email, mobile, or seller registration is already in use.', code: 'ACCOUNT_EXISTS' });
    return next(err);
  }
}

async function registerDelivery(req, res, next) {
  try {
    const {
      name,
      email,
      phone,
      password,
      vehicleType,
      vehicleNumber,
      governmentIdType,
      governmentIdNumber,
      drivingLicenceNumber,
      bankDetails,
      lat,
      lng,
      accuracy,
    } = req.body;
    const cleanEmail = String(email || '').toLowerCase().trim();
    const cleanPhone = String(phone || '').trim();
    const cleanVehicle = vehicleNumber ? String(vehicleNumber).trim().toUpperCase() : '';
    const cleanId = String(governmentIdNumber || '').trim();
    const cleanLicence = String(drivingLicenceNumber || '').trim();
    const acct = String(bankDetails?.accountNumber || '').trim();

    const accuracyThreshold = env.deliveryGpsAccuracyThresholdMeters;
    const hasInitialAccuracy = accuracy !== undefined && accuracy !== null && accuracy !== '';
    let initialGpsCheck = null;
    let validCoords = null;
    if (lat !== undefined && lng !== undefined && lat !== null && lng !== null) {
      if (hasInitialAccuracy) {
        initialGpsCheck = validateLiveGpsInput({
          lat,
          lng,
          accuracy,
          capturedAt: req.body?.capturedAt ?? req.body?.timestamp,
          gracePeriodMs: env.deliveryGpsGracePeriodMs,
          acceptedLimitMeters: accuracyThreshold,
        });
        if (!initialGpsCheck.ok) {
          return sendError(res, {
            status: 400,
            message: initialGpsCheck.message,
            code: initialGpsCheck.code,
          });
        }
      } else {
        validCoords = parseOptionalCoordinates(lat, lng);
      }
    }

    const [emailUser, phoneUser] = await Promise.all([
      User.findOne({ email: cleanEmail }).select('+password'),
      cleanPhone ? User.findOne({ phone: cleanPhone }).select('+password') : Promise.resolve(null),
    ]);

    if (emailUser && phoneUser && String(emailUser._id) !== String(phoneUser._id)) {
      return sendError(res, {
        status: 409,
        message: 'Email and mobile number belong to different existing accounts.',
        code: 'ACCOUNT_MISMATCH_CONFLICT',
      });
    }
    if (!emailUser && phoneUser) {
      return sendError(res, {
        status: 409,
        message: 'This mobile number is already registered with another account.',
        code: 'PHONE_EXISTS',
      });
    }
    if (emailUser && cleanPhone && emailUser.phone && emailUser.phone !== cleanPhone) {
      return sendError(res, {
        status: 409,
        message: 'This email is already registered with a different mobile number. Please sign in or use your registered mobile.',
        code: 'PHONE_CONFLICT',
      });
    }

    let user = emailUser;
    if (user) {
      const passwordOk = await user.comparePassword(password);
      if (!passwordOk) {
        return sendError(res, {
          status: 409,
          message: 'This email or mobile is already registered. Please sign in with your password instead.',
          code: 'ACCOUNT_EXISTS',
        });
      }
      if (!['DELIVERY_PARTNER', 'CUSTOMER'].includes(user.role)) {
        return sendError(res, {
          status: 409,
          message: `This email is registered as a ${user.role} account. Please use a separate email for delivery registration.`,
          code: 'ROLE_CONFLICT',
        });
      }
      if (user.role === 'CUSTOMER') {
        user.role = 'DELIVERY_PARTNER';
      }
      if (!user.phone && cleanPhone) {
        user.phone = cleanPhone;
      }
      user.lastLoginAt = new Date();
      await user.save();

      const existingPartner = await DeliveryPartner.findOne({ user: user._id });
      if (existingPartner) {
        const tokens = await issueAuthTokens(user, req);
        setRefreshCookie(res, req, tokens.refreshToken);
        const statusMsg =
          existingPartner.status === 'ACTIVE'
            ? 'Your delivery partner profile is already approved. Signing you in to Rider Companion.'
            : existingPartner.documents?.verificationStatus === 'REJECTED'
            ? `Existing application requires attention: ${existingPartner.documents?.rejectionReason || 'Update rejected KYC documents'}`
            : `Existing delivery application is ${existingPartner.status}. Opening your Rider dashboard.`;
        return sendSuccess(res, {
          status: 200,
          message: statusMsg,
          data: {
            user: presentUser(user),
            partner: existingPartner,
            existingPartner: true,
            partnerStatus: existingPartner.status,
            ...tokens,
          },
        });
      }
    } else {
      user = await User.create({
        name: name.trim(),
        email: cleanEmail,
        phone: cleanPhone,
        password,
        role: 'DELIVERY_PARTNER',
        lastLoginAt: new Date(),
      });
    }

    let partner = null;
    if (cleanVehicle) {
      const conflictOr = [{ vehicleNumber: cleanVehicle }];
      if (cleanLicence) conflictOr.push({ 'documents.drivingLicenceNumber': cleanLicence });
      if (cleanPhone) conflictOr.push({ phone: cleanPhone });
      const conflictingPartner = await DeliveryPartner.findOne({
        user: { $ne: user._id },
        $or: conflictOr,
      }).lean();
      if (conflictingPartner) {
        const conflictMsg =
          conflictingPartner.vehicleNumber === cleanVehicle
            ? 'This vehicle number is already registered with another delivery partner.'
            : cleanLicence && conflictingPartner.documents?.drivingLicenceNumber === cleanLicence
            ? 'This driving licence number is already registered with another delivery partner.'
            : 'This mobile number is already registered with another delivery partner.';
        return sendError(res, { status: 409, message: conflictMsg, code: 'PARTNER_DUPLICATE_CONFLICT' });
      }

      partner = new DeliveryPartner({
        user: user._id,
        fullName: user.name,
        phone: cleanPhone,
        email: user.email,
        documents: {
          governmentIdType: governmentIdType || 'AADHAAR',
          governmentIdNumberMasked: cleanId ? `XXXX${cleanId.slice(-4)}` : 'XXXX0000',
          drivingLicenceNumber: cleanLicence,
          verified: false,
        },
        vehicleType: vehicleType || 'BIKE',
        vehicleNumber: cleanVehicle,
        bankDetails: {
          accountHolder: bankDetails?.accountHolder || user.name,
          accountNumberMasked: acct.length > 4 ? `XXXX${acct.slice(-4)}` : 'XXXX0000',
          ifscCode: String(bankDetails?.ifscCode || '').trim().toUpperCase(),
          upiId: String(bankDetails?.upiId || '').trim(),
        },
        ...(validCoords
          ? { currentLocation: { type: 'Point', coordinates: validCoords }, gpsPermissionGranted: true, locationUpdatedAt: new Date() }
          : { gpsPermissionGranted: false }),
        isOnline: false,
        status: 'PENDING_VERIFICATION',
      });
      if (initialGpsCheck?.ok) {
        applyPartnerGpsReading({
          partner,
          coords: initialGpsCheck.coords,
          accuracyMeters: initialGpsCheck.accuracy,
          source: 'REGISTRATION',
          acceptedLimitMeters: accuracyThreshold,
        });
      }
      await partner.save();
    }

    const tokens = await issueAuthTokens(user, req);
    setRefreshCookie(res, req, tokens.refreshToken);

    await recordAudit({
      actor: user._id,
      actorRole: 'DELIVERY_PARTNER',
      action: 'DELIVERY_USER_REGISTERED',
      resourceType: 'User',
      resourceId: user._id,
      details: { partnerId: partner?._id || null, status: partner?.status || null },
      ipAddress: req.ip,
    });

    return sendSuccess(res, {
      status: 201,
      message: partner
        ? 'Delivery Partner application submitted! Pending verification & Admin approval.'
        : 'Delivery Partner account registered cleanly. Complete KYC inside Rider Companion.',
      data: { user: presentUser(user), partner, ...tokens },
    });
  } catch (err) {
    if (err.code === 11000) {
      return sendError(res, {
        status: 409,
        message: 'Email, mobile, or vehicle details are already registered.',
        code: 'ACCOUNT_EXISTS',
      });
    }
    return next(err);
  }
}

function isRoleAllowedForPortal(userRole, portal) {
  const p = String(portal || '').toLowerCase();
  if (!p) return true;
  if (p === 'super-admin') return userRole === 'SUPER_ADMIN';
  if (p === 'admin') {
    return ['ADMIN', 'SUPER_ADMIN', 'OPS_ADMIN', 'SELLER_ADMIN', 'DELIVERY_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_ADMIN', 'CATALOGUE_MANAGER'].includes(userRole);
  }
  if (p === 'seller') return ['SELLER', 'SELLER_STAFF', 'ADMIN', 'SUPER_ADMIN'].includes(userRole);
  if (p === 'delivery') return ['DELIVERY_PARTNER', 'ADMIN', 'SUPER_ADMIN'].includes(userRole);
  return true;
}

async function login(req, res, next) {
  try {
    const { identifier, email, password, portal } = req.body;
    const lookup = (identifier || email || '').trim();
    if (!lookup || !password) {
      return sendError(res, { status: 400, message: 'Email/phone and password are required', code: 'MISSING_CREDENTIALS' });
    }

    const user = await User.findOne({
      $or: [{ email: lookup.toLowerCase() }, { phone: lookup }],
    }).select('+password');

    if (!user || !(await user.comparePassword(password))) {
      return sendError(res, { status: 401, message: 'Invalid email/phone or password', code: 'INVALID_CREDENTIALS' });
    }
    if (!user.isActive) {
      return sendError(res, { status: 403, message: 'Account suspended. Please contact support.', code: 'ACCOUNT_SUSPENDED' });
    }
    if (portal && !isRoleAllowedForPortal(user.role, portal)) {
      return sendError(res, {
        status: 403,
        message: `Access denied: ${user.role} account cannot sign in to ${portal} portal`,
        code: 'PORTAL_ROLE_MISMATCH',
      });
    }

    const now = new Date();
    const [, tokens] = await Promise.all([
      User.updateOne({ _id: user._id }, { $set: { lastLoginAt: now } }),
      issueAuthTokens(user, req),
    ]);
    user.lastLoginAt = now;
    setRefreshCookie(res, req, tokens.refreshToken);

    await recordAudit({
      actor: user._id,
      actorRole: user.role,
      action: 'USER_LOGIN',
      resourceType: 'User',
      resourceId: user._id,
      details: { portal: portal || 'direct' },
      ipAddress: req.ip,
    });

    return sendSuccess(res, {
      message: 'Logged in successfully',
      data: { user: presentUser(user), ...tokens },
    });
  } catch (err) {
    return next(err);
  }
}

async function refresh(req, res, next) {
  try {
    const refreshToken = extractRefreshToken(req);
    if (!refreshToken) {
      return sendError(res, { status: 400, message: 'Refresh token required', code: 'REFRESH_REQUIRED' });
    }

    const tokenHash = hashToken(refreshToken);
    const stored = await RefreshToken.findOne({ tokenHash });

    if (!stored) {
      clearRefreshCookie(res, req);
      return sendError(res, { status: 401, message: 'Invalid or expired refresh token', code: 'INVALID_REFRESH_TOKEN' });
    }

    // Detect revoked refresh token reuse and revoke active sessions defensively
    if (stored.revokedAt) {
      await RefreshToken.updateMany({ user: stored.user, revokedAt: null }, { $set: { revokedAt: new Date() } });
      clearRefreshCookie(res, req);
      return sendError(res, { status: 401, message: 'Refresh token already rotated; please sign in again', code: 'TOKEN_REUSE_DETECTED' });
    }

    if (stored.expiresAt <= new Date()) {
      clearRefreshCookie(res, req);
      return sendError(res, { status: 401, message: 'Refresh token expired; please sign in again', code: 'REFRESH_EXPIRED' });
    }

    const user = await User.findById(stored.user);
    if (!user || !user.isActive) {
      clearRefreshCookie(res, req);
      return sendError(res, { status: 401, message: 'User account inactive', code: 'UNAUTHORIZED' });
    }

    stored.revokedAt = new Date();
    await stored.save();

    const tokens = await issueAuthTokens(user, req);
    setRefreshCookie(res, req, tokens.refreshToken);

    return sendSuccess(res, {
      message: 'Token refreshed',
      data: { user: presentUser(user), ...tokens },
    });
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    const refreshToken = extractRefreshToken(req);
    if (refreshToken) {
      await RefreshToken.updateOne({ tokenHash: hashToken(refreshToken) }, { $set: { revokedAt: new Date() } });
    }
    clearRefreshCookie(res, req);
    return sendSuccess(res, { message: 'Logged out cleanly' });
  } catch (err) {
    return next(err);
  }
}

async function getMe(req, res) {
  return sendSuccess(res, { data: { user: presentUser(req.user) } });
}

async function getActiveSessions(req, res, next) {
  try {
    const sessions = await RefreshToken.find({
      user: req.user._id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .select('deviceLabel ipAddress userAgent createdAt expiresAt')
      .sort({ createdAt: -1 })
      .lean();
    return sendSuccess(res, { data: sessions });
  } catch (err) {
    return next(err);
  }
}

async function revokeAllSessions(req, res, next) {
  try {
    await RefreshToken.updateMany({ user: req.user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: 'SESSIONS_REVOKED',
      resourceType: 'User',
      resourceId: req.user._id,
    });
    return sendSuccess(res, { message: 'All active sessions revoked' });
  } catch (err) {
    return next(err);
  }
}

async function exportMyData(req, res, next) {
  try {
    const orders = await QuickOrder.find({ customer: req.user._id }).select('-pickupOtp').lean();
    await recordAudit({
      actor: req.user._id,
      actorRole: req.user.role,
      action: 'PRIVACY_DATA_EXPORT',
      resourceType: 'User',
      resourceId: req.user._id,
    });
    return sendSuccess(res, {
      message: 'Personal data export generated',
      data: {
        profile: presentUser(req.user),
        orderCount: orders.length,
        orders,
        exportedAt: new Date(),
      },
    });
  } catch (err) {
    return next(err);
  }
}

const passwordResetTokens = new Map();

async function forgotPassword(req, res, next) {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email) {
      return sendError(res, { status: 400, message: 'Email is required', code: 'EMAIL_REQUIRED' });
    }
    const user = await User.findOne({ email });
    if (!user) {
      return sendError(res, { status: 404, message: 'No account found with that email', code: 'USER_NOT_FOUND' });
    }
    const resetCode = String(crypto.randomInt(100000, 999999));
    passwordResetTokens.set(email, {
      codeHash: hashToken(resetCode),
      expiresAt: Date.now() + 15 * 60 * 1000,
    });
    sendNotification({
      recipientId: user._id,
      eventType: 'PASSWORD_RESET_CODE',
      title: 'WayneMart Password Reset Code',
      body: `Use verification code ${resetCode} to reset your password (valid 15 mins).`,
    }).catch(() => {});

    return sendSuccess(res, {
      message: 'Verification code generated and sent to your notifications/email',
      data: env.nodeEnv !== 'production' ? { devResetCode: resetCode } : {},
    });
  } catch (err) {
    return next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    const { email, code, newPassword } = req.body;
    const normalized = String(email || '').trim().toLowerCase();
    const record = passwordResetTokens.get(normalized);
    if (!record || record.expiresAt < Date.now() || record.codeHash !== hashToken(String(code || '').trim())) {
      return sendError(res, { status: 400, message: 'Invalid or expired reset verification code', code: 'INVALID_RESET_CODE' });
    }
    if (!newPassword || newPassword.length < 6) {
      return sendError(res, { status: 400, message: 'New password must be at least 6 characters', code: 'WEAK_PASSWORD' });
    }
    const user = await User.findOne({ email: normalized });
    if (!user) {
      return sendError(res, { status: 404, message: 'Account not found', code: 'USER_NOT_FOUND' });
    }
    user.password = newPassword;
    await user.save();
    passwordResetTokens.delete(normalized);
    await RefreshToken.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });

    return sendSuccess(res, { message: 'Password reset successfully! You can sign in now.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  registerSeller,
  registerDelivery,
  login,
  refresh,
  logout,
  getMe,
  getActiveSessions,
  revokeAllSessions,
  exportMyData,
  forgotPassword,
  resetPassword,
};
