const crypto = require('crypto');

function createIdempotencyKey(runId, nodeId, attempt = 1) {
  const hash = crypto.createHash('sha256');
  hash.update(`${runId}:${nodeId}:${attempt}`);
  return hash.digest('hex');
}

module.exports = { createIdempotencyKey };