const Notification = require('../models/Notification');
const User = require('../models/User');
const { sendSuccess } = require('../views/apiResponseView');

async function getMyNotifications(req, res, next) {
  try {
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 }).limit(40).lean(),
      Notification.countDocuments({ recipient: req.user._id, isRead: false }),
    ]);
    return sendSuccess(res, { data: { notifications, unreadCount } });
  } catch (err) {
    return next(err);
  }
}

async function markAsRead(req, res, next) {
  try {
    if (req.params.id === 'all') {
      await Notification.updateMany({ recipient: req.user._id, isRead: false }, { $set: { isRead: true, readAt: new Date() } });
    } else {
      await Notification.findOneAndUpdate(
        { _id: req.params.id, recipient: req.user._id },
        { $set: { isRead: true, readAt: new Date() } }
      );
    }
    const unreadCount = await Notification.countDocuments({ recipient: req.user._id, isRead: false });
    return sendSuccess(res, { message: 'Marked as read', data: { unreadCount } });
  } catch (err) {
    return next(err);
  }
}

async function updatePreferences(req, res, next) {
  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { notificationPreferences: req.body } },
      { new: true }
    );
    return sendSuccess(res, { message: 'Notification preferences saved', data: user.notificationPreferences });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMyNotifications,
  markAsRead,
  updatePreferences,
};
