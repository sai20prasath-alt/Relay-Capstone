const mongoose = require('mongoose');

const workflowSchema = new mongoose.Schema({
  name: { type: String, required: true },
  workflowKey: { type: String, default: '' },
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  nodes: { type: Array, default: [] },
  edges: { type: Array, default: [] },
  secret: { type: String, default: '' },
  limits: {
    type: Object,
    default: { maxSteps: 50 }
  },
  // Incremented every time this workflow is (re)published.
  version: { type: Number, default: 0 },
  // Frozen copy of {name, nodes, edges, limits, version} at last publish time.
  // Runs snapshot this (not the live/editable workflow) so later edits never
  // affect in-flight or historical runs.
  publishedDefinition: { type: Object, default: null },
  publishedAt: { type: Date, default: null },
  validationErrors: { type: Array, default: [] },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

workflowSchema.pre('save', function preSave(next) {
  this.updatedAt = new Date();
  next();
});

module.exports = mongoose.model('Workflow', workflowSchema);
