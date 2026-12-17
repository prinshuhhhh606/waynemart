const crypto = require('crypto');
const AuditLog = require('../models/AuditLog');
const OutboxEvent = require('../models/OutboxEvent');

async function recordAudit({ actor = null, actorRole = 'SYSTEM', action, resourceType, resourceId = '', ipAddress = '', details = {} }) {
  try {
    return await AuditLog.create({
      actor,
      actorRole,
      action,
      resourceType,
      resourceId: String(resourceId || ''),
      ipAddress,
      details,
    });
  } catch (err) {
    console.warn('[Audit] Failed to record audit log:', err.message);
    return null;
  }
}

async function emitDomainEvent({ eventType, aggregateType, aggregateId, payload, session = null }) {
  const eventId = `EVT-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const doc = {
    eventId,
    eventType,
    aggregateType,
    aggregateId: String(aggregateId),
    payload,
    status: 'PROCESSED',
    processedAt: new Date(),
  };

  if (session) {
    await OutboxEvent.create([doc], { session });
  } else {
    await OutboxEvent.create(doc);
  }
  return doc;
}

module.exports = {
  recordAudit,
  emitDomainEvent,
};
