const Notification = require('../models/Notification');
const User = require('../models/User');
const { getFirebaseMessaging } = require('../config/firebase');
const { renderEmailTemplate } = require('../views/emailView');

let ioInstance = null;

function setSocketIo(io) {
  ioInstance = io;
}

async function sendNotification({ recipientId, eventType, title, body, metadata = {}, channels = ['IN_APP', 'PUSH'] }) {
  if (!recipientId) return null;

  const user = await User.findById(recipientId).select('name email phone fcmTokens notificationPreferences');
  const prefs = user?.notificationPreferences || { inApp: true, push: true, email: true, sms: true, whatsapp: false };
  const deliveryLogs = [];

  if (channels.includes('IN_APP') && prefs.inApp !== false) {
    deliveryLogs.push({ channel: 'IN_APP', status: 'SENT', detail: 'Stored in DB & emitted via Socket.IO' });
  }

  if (channels.includes('PUSH') && prefs.push !== false) {
    const fcm = getFirebaseMessaging();
    if (fcm && user?.fcmTokens?.length) {
      try {
        await fcm.sendEachForMulticast({
          tokens: user.fcmTokens,
          notification: { title, body },
          data: { eventType, ...Object.fromEntries(Object.entries(metadata).map(([k, v]) => [k, String(v)])) },
        });
        deliveryLogs.push({ channel: 'PUSH', status: 'SENT', detail: `Sent to ${user.fcmTokens.length} FCM token(s)` });
      } catch (err) {
        deliveryLogs.push({ channel: 'PUSH', status: 'FAILED', detail: err.message });
      }
    } else {
      deliveryLogs.push({ channel: 'PUSH', status: 'SKIPPED', detail: 'FCM not configured or no device token' });
    }
  }

  if (channels.includes('EMAIL') && prefs.email !== false && user?.email) {
    renderEmailTemplate({ title, recipientName: user.name, headline: title, body });
    deliveryLogs.push({ channel: 'EMAIL', status: 'QUEUED', detail: `Prepared email for ${user.email}` });
  }

  if (channels.includes('SMS') && prefs.sms !== false && user?.phone) {
    deliveryLogs.push({ channel: 'SMS', status: 'QUEUED', detail: `SMS template queued for ${user.phone}` });
  }

  const notification = await Notification.create({
    recipient: recipientId,
    eventType,
    title,
    body,
    channels,
    deliveryLogs,
    metadata,
  });

  if (ioInstance) {
    ioInstance.to(`user:${recipientId}`).emit('notification:new', notification);
  }

  return notification;
}

module.exports = {
  setSocketIo,
  sendNotification,
};
