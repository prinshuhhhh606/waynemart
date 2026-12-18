const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    eventType: { type: String, required: true, index: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    channels: [{ type: String, enum: ['IN_APP', 'PUSH', 'EMAIL', 'SMS', 'WHATSAPP'] }],
    deliveryLogs: [
      {
        channel: String,
        status: { type: String, enum: ['SENT', 'QUEUED', 'FAILED', 'SKIPPED'], default: 'SENT' },
        detail: String,
        timestamp: { type: Date, default: Date.now },
      },
    ],
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
    retries: { type: Number, default: 0 },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
