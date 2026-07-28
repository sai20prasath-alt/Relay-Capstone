const crypto = require('crypto');
const { RELAY_WEBHOOK_SECRET_SALT } = require('../config/env');

function verifyWebhookSecret(workflow, headerValue) {
  if (!headerValue || !workflow || !workflow._id) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', RELAY_WEBHOOK_SECRET_SALT)
    .update(String(workflow._id))
    .digest('hex');
  return expected === headerValue;
}

function requireWebhookSecret(req, res, next) {
  const secret = req.headers['x-relay-secret'];
  if (!secret) {
    return res.status(401).json({ error: 'missing_webhook_secret' });
  }
  req.webhookSecret = secret;
  next();
}

module.exports = { verifyWebhookSecret, requireWebhookSecret };