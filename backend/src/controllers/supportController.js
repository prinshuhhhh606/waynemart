const SupportTicket = require('../models/SupportTicket');
const { sendSuccess, sendError } = require('../views/apiResponseView');
const { sendNotification } = require('../services/notificationService');

async function createTicket(req, res, next) {
  try {
    const { relatedOrderId, relatedStoreId, category = 'ORDER_ISSUE', priority = 'MEDIUM', subject, description, attachments = [] } = req.body;
    const slaHours = priority === 'CRITICAL' ? 2 : priority === 'HIGH' ? 6 : 24;
    const ticket = await SupportTicket.create({
      ticketNumber: `TKT-${Date.now().toString().slice(-6)}`,
      createdBy: req.user._id,
      creatorRole: req.user.role,
      relatedOrder: relatedOrderId || null,
      relatedStore: relatedStoreId || null,
      category,
      priority,
      subject,
      description,
      slaDueAt: new Date(Date.now() + slaHours * 60 * 60 * 1000),
      messages: [
        {
          sender: req.user._id,
          senderRole: req.user.role,
          message: description,
          attachments,
        },
      ],
    });
    return sendSuccess(res, { status: 201, message: 'Support ticket raised', data: ticket });
  } catch (err) {
    return next(err);
  }
}

async function listTickets(req, res, next) {
  try {
    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'SUPPORT_ADMIN', 'OPS_ADMIN', 'FINANCE_ADMIN'].includes(req.user.role);
    const filter = isAdmin ? {} : { createdBy: req.user._id };
    if (req.query.status && req.query.status !== 'ALL') filter.status = req.query.status;

    const tickets = await SupportTicket.find(filter)
      .populate('createdBy', 'name email role')
      .populate('relatedOrder', 'orderNumber status priceSnapshot.grandTotal')
      .sort({ createdAt: -1 })
      .limit(80)
      .lean();

    // Hide internal admin notes from non-admin viewers
    const sanitized = tickets.map((t) => ({
      ...t,
      messages: (t.messages || []).filter((m) => isAdmin || !m.isInternalNote),
    }));

    return sendSuccess(res, { data: sanitized });
  } catch (err) {
    return next(err);
  }
}

async function replyToTicket(req, res, next) {
  try {
    const { message, isInternalNote = false, status, resolutionSummary } = req.body;
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return sendError(res, { status: 404, message: 'Ticket not found', code: 'TICKET_NOT_FOUND' });

    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'SUPPORT_ADMIN', 'OPS_ADMIN', 'FINANCE_ADMIN'].includes(req.user.role);
    if (!isAdmin && String(ticket.createdBy) !== String(req.user._id)) {
      return sendError(res, { status: 403, message: 'Forbidden', code: 'FORBIDDEN' });
    }

    if (message) {
      ticket.messages.push({
        sender: req.user._id,
        senderRole: req.user.role,
        message,
        isInternalNote: isAdmin ? Boolean(isInternalNote) : false,
      });
    }

    if (isAdmin && status) {
      ticket.status = status;
      if (status === 'ESCALATED') ticket.escalatedAt = new Date();
      if (resolutionSummary) ticket.resolutionSummary = resolutionSummary;
    }

    await ticket.save();

    if (isAdmin && !isInternalNote && String(ticket.createdBy) !== String(req.user._id)) {
      sendNotification({
        recipientId: ticket.createdBy,
        eventType: 'SUPPORT_TICKET_UPDATE',
        title: `Update on ticket ${ticket.ticketNumber}`,
        body: message || `Status updated to ${ticket.status}`,
      }).catch(() => {});
    }

    return sendSuccess(res, { message: 'Ticket updated', data: ticket });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createTicket,
  listTickets,
  replyToTicket,
};
