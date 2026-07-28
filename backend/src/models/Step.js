const mongoose = require('mongoose');

const stepSchema = new mongoose.Schema({
  runId: { type: mongoose.Schema.Types.ObjectId, ref: 'Run', required: true },
  nodeId: { type: String, required: true },
  input: { type: Object, default: {} },
  output: { type: Object, default: {} },
  attempts: { type: Number, default: 0 },
  status: { type: String, default: 'pending' },
  timing: { type: Object, default: {} },
  tokens: { type: Object, default: {} },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Step', stepSchema);
