const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const QuickOrder = require('../models/QuickOrder');
const { sendSuccess, sendError, presentUser } = require('../views/apiResponseView');
const { recordAudit } = require('../services/auditService');
const { sendNotification } = require('../services/notificationService');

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
    const { name, email, phone, password, role = 'CUSTOMER', referralCode } = req.body;
    const allowedSelfSignupRoles = ['CUSTOMER', 'SELLER', 'DELIVERY_PARTNER'];
    const finalRole = allowedSelfSignupRoles.includes(role) ? role : 'CUSTOMER';

    const existing = await User.findOne({ $or: [{ email: email.toLowerCase() }, ...(phone ? [{ phone }] : [])] });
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
      name,
      email: email.toLowerCase(),
      phone,
      password,
      role: finalRole,
      referredBy,
      walletBalance: referredBy ? 50 : 0,
      loyaltyPoints: referredBy ? 50 : 25,
      lastLoginAt: new Date(),
    });

    const tokens = await issueAuthTokens(user, req);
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
      message: 'Account registered successfully',
      data: { user: presentUser(user), ...tokens },
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { identifier, email, password } = req.body;
    const lookup = (identifier || email || '').trim();
    if (!lookup || !password) {
      return sendError(res, { status: 400, message: 'Email/phone and password are required', code: 'MISSING_CREDENTIALS' });
    }

    const user = await User.findOne({
      $or: [{ email: lookup.toLowerCase() }, { phone: lookup }],
    }).select('+password');

    if (!user || !(await user.comparePassword(password))) {
      return sendError(res, { status: 401, message: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }
    if (!user.isActive) {
      return sendError(res, { status: 403, message: 'Account suspended. Please contact support.', code: 'ACCOUNT_SUSPENDED' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await issueAuthTokens(user, req);
    await recordAudit({
      actor: user._id,
      actorRole: user.role,
      action: 'USER_LOGIN',
      resourceType: 'User',
      resourceId: user._id,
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
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return sendError(res, { status: 400, message: 'Refresh token required', code: 'REFRESH_REQUIRED' });
    }

    const stored = await RefreshToken.findOne({
      tokenHash: hashToken(refreshToken),
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!stored) {
      return sendError(res, { status: 401, message: 'Invalid or expired refresh token', code: 'INVALID_REFRESH_TOKEN' });
    }

    const user = await User.findById(stored.user);
    if (!user || !user.isActive) {
      return sendError(res, { status: 401, message: 'User account inactive', code: 'UNAUTHORIZED' });
    }

    stored.revokedAt = new Date();
    await stored.save();

    const tokens = await issueAuthTokens(user, req);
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
    const { refreshToken } = req.body || {};
    if (refreshToken) {
      await RefreshToken.updateOne({ tokenHash: hashToken(refreshToken) }, { $set: { revokedAt: new Date() } });
    }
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
      .sort({ createdAt: -1 });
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
