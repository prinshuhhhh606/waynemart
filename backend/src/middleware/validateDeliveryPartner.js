const DeliveryPartner = require('../models/DeliveryPartner');
const { sendError } = require('../views/apiResponseView');

function validateDeliveryPartner({ requireActive = false } = {}) {
  return async (req, res, next) => {
    try {
      const partner = await DeliveryPartner.findOne({ user: req.user._id });
      if (!partner) {
        return sendError(res, {
          status: 404,
          message: 'Delivery partner profile not registered yet',
          code: 'PARTNER_NOT_FOUND',
        });
      }

      if (requireActive && partner.status !== 'ACTIVE') {
        return sendError(res, {
          status: 403,
          message: `Partner account must be ACTIVE (current: ${partner.status})`,
          code: 'PARTNER_NOT_ACTIVE',
        });
      }

      req.deliveryPartner = partner;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = { validateDeliveryPartner };
