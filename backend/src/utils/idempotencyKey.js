const crypto = require('crypto');

function createIdempotencyKey(runId, nodeId) {
  const hash = crypto.createHash('sha256');
  hash.update(`${runId}:${nodeId}`);
  return hash.digest('hex');
}

module.exports = { createIdempotencyKey };