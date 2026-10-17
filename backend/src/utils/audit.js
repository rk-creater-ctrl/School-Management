const ActivityLog = require('../models/ActivityLog');

function getClientIp(req) {
  return (
    req.headers['cf-connecting-ip'] ||
    req.headers['x-forwarded-for']?.split(',')[0].trim() ||
    req.ip ||
    ''
  );
}

async function writeActivity(req, action, module, entityId, metadata = {}) {
  try {
    await ActivityLog.create({
      actor: req.user?._id,
      actorRole: req.user?.role,
      action,
      module,
      entityId,
      ipAddress: getClientIp(req),
      userAgent: req.get('user-agent'),
      metadata,
    });
  } catch (error) {
    console.error('Activity log failed:', error.message);
  }
}

module.exports = { writeActivity };
