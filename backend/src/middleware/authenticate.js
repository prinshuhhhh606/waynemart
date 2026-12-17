const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const { sendError } = require('../views/apiResponseView');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return sendError(res, { status: 401, message: 'Authentication token required', code: 'UNAUTHORIZED' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(decoded.sub).select('-password');
    if (!user || !user.isActive) {
      return sendError(res, { status: 401, message: 'Account inactive or not found', code: 'UNAUTHORIZED' });
    }

    req.user = user;
    return next();
  } catch (err) {
    return sendError(res, {
      status: 401,
      message: err.name === 'TokenExpiredError' ? 'Access token expired' : 'Invalid authentication token',
      code: 'INVALID_TOKEN',
    });
  }
}

async function optionalAuthenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (token) {
      const decoded = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(decoded.sub).select('-password');
      if (user && user.isActive) req.user = user;
    }
  } catch {
    // Guest browsing continues cleanly
  }
  return next();
}

module.exports = {
  authenticate,
  optionalAuthenticate,
};
