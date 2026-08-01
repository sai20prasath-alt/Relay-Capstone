const mongoose = require('mongoose');

const runSchema = new mongoose.Schema({
  workflowId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workflow', required: true },
  // Frozen workflow definition at trigger time - editing/republishing the
  // workflow later never changes an in-flight or historical run.
  definitionSnapshot: { type: Object, required: true },
  status: {
    type: String,
    enum: ['queued', 'running', 'waiting_approval', 'succeeded', 'failed', 'cancelled'],
    default: 'queued'
  },
  // id of the node to execute next; null once the run has finished.
  currentNodeId: { type: String, default: null },
  // number of steps executed so far in this run (enforces limits.maxSteps).
  currentStepCount: { type: Number, default: 0 },
  // legacy/compat alias some callers may still read.
  currentStep: { type: Number, default: 0 },
  input: { type: Object, default: {} },
  output: { type: Object, default: {} },
  failureReason: { type: String, default: '' },
  triggeredBy: {
    type: String,
    enum: ['manual', 'webhook'],
    default: 'manual'
  },
  // Durable-queue lock fields, so exactly one worker owns a run at a time.
  lockedBy: { type: String, default: null },
  lockedAt: { type: Date, default: null },
  startedAt: { type: Date, default: null },
  finishedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

runSchema.pre('save', function preSave(next) {
  this.updatedAt = new Date();
  this.currentStep = this.currentStepCount;
  next();
});

module.exports = mongoose.model('Run', runSchema);
