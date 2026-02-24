const prisma = require('../db');

/**
 * Write an audit log entry.
 * @param {Object} params
 * @param {string} params.action - AuditAction enum value
 * @param {string} params.actorId - Discord ID or system identifier
 * @param {string} [params.targetId] - Job ID or Cleaner ID
 * @param {Object} [params.details] - Additional JSON details
 */
async function log({ action, actorId, targetId = null, details = null }) {
  try {
    await prisma.auditLog.create({
      data: { action, actorId, targetId, details },
    });
  } catch (error) {
    console.error('Audit log write failed:', error);
  }
}

/**
 * Query recent audit logs with optional filters.
 */
async function query({ action, actorId, targetId, limit = 25 } = {}) {
  const where = {};
  if (action) where.action = action;
  if (actorId) where.actorId = actorId;
  if (targetId) where.targetId = targetId;

  return prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

module.exports = { log, query };
