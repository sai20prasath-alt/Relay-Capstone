const mongoose = require('mongoose');

const approvalSchema = new mongoose.Schema({
  runId: { type: mongoose.Schema.Types.ObjectId, ref: 'Run', required: true },
  stepId: { type: mongoose.Schema.Types.ObjectId, ref: 'Step', required: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  resumeNodeId: { type: String, default: null },
  decidedBy: { type: String, default: '' },
  decidedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Approval', approvalSchema);
