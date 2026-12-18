const mongoose = require('mongoose');

const supportMessageSchema = new mongoose.Schema(
  {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    senderRole: { type: String, required: true },
    message: { type: String, required: true },
    isInternalNote: { type: Boolean, default: false },
    attachments: [{ type: String }],
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const supportTicketSchema = new mongoose.Schema(
  {
    ticketNumber: { type: String, required: true, unique: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    creatorRole: { type: String, required: true },
    relatedOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'QuickOrder', default: null },
    relatedStore: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', default: null },
    category: {
      type: String,
      enum: [
        'ORDER_ISSUE',
        'REFUND_DISPUTE',
        'DELIVERY_DISPUTE',
        'SELLER_DISPUTE',
        'DAMAGED_OR_MISSING_ITEM',
        'PAYMENT_ISSUE',
        'FRAUD_REVIEW',
        'ACCOUNT_PRIVACY',
        'GENERAL',
      ],
      default: 'ORDER_ISSUE',
    },
    priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], default: 'MEDIUM' },
    status: {
      type: String,
      enum: ['OPEN', 'IN_PROGRESS', 'ESCALATED', 'RESOLVED', 'CLOSED'],
      default: 'OPEN',
      index: true,
    },
    subject: { type: String, required: true },
    description: { type: String, required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    slaDueAt: { type: Date },
    escalatedAt: { type: Date, default: null },
    resolutionSummary: { type: String, default: '' },
    messages: [supportMessageSchema],
  },
  { timestamps: true }
);

supportTicketSchema.index({ createdBy: 1, createdAt: -1 });
supportTicketSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('SupportTicket', supportTicketSchema);
