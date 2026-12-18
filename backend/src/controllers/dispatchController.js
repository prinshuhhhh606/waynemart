const DeliveryAssignment = require('../models/DeliveryAssignment');
const DeliveryPartner = require('../models/DeliveryPartner');
const QuickOrder = require('../models/QuickOrder');
const { sendSuccess } = require('../views/apiResponseView');
const { initiateAutoDispatch, manualAssignPartner } = require('../services/dispatchService');

async function getDispatchMonitor(_req, res, next) {
  try {
    const [assignments, unassignedOrders, activePartners] = await Promise.all([
      DeliveryAssignment.find({})
        .populate('order', 'orderNumber status dispatchStatus priceSnapshot deliveryAddress createdAt')
        .populate('store', 'name address')
        .populate('assignedPartner', 'fullName phone vehicleNumber currentLocation')
        .populate('currentCandidate', 'fullName vehicleNumber')
        .sort({ updatedAt: -1 })
        .limit(60)
        .lean(),
      QuickOrder.find({
        status: { $in: ['READY_FOR_PICKUP', 'PACKED'] },
        deliveryPartner: null,
      })
        .populate('store', 'name address')
        .sort({ createdAt: 1 })
        .lean(),
      DeliveryPartner.find({ status: 'ACTIVE' })
        .select('fullName phone vehicleType vehicleNumber isOnline activeOrderCount maxBatchCapacity currentLocation locationUpdatedAt metrics')
        .sort({ isOnline: -1 })
        .lean(),
    ]);

    return sendSuccess(res, {
      data: {
        assignments,
        unassignedOrders,
        activePartners,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function triggerAutoDispatch(req, res, next) {
  try {
    const assignment = await initiateAutoDispatch(req.params.orderId);
    return sendSuccess(res, { message: 'Auto-dispatch initiated', data: assignment });
  } catch (err) {
    return next(err);
  }
}

async function manualAssign(req, res, next) {
  try {
    const { partnerId } = req.body;
    const result = await manualAssignPartner({
      orderId: req.params.orderId,
      partnerId,
      adminUserId: req.user._id,
    });
    return sendSuccess(res, { message: 'Partner manually assigned', data: result });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDispatchMonitor,
  triggerAutoDispatch,
  manualAssign,
};
