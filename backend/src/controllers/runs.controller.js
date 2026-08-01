const Run = require('../models/Run');
const Workflow = require('../models/Workflow');

const ALLOWED_TRIGGERED_BY = new Set(['manual', 'webhook']);

function normalizeTriggeredBy(value) {
  return ALLOWED_TRIGGERED_BY.has(value) ? value : 'manual';
}

async function listRuns(req, res) {
  const runs = await Run.find({}).sort({ createdAt: -1 }).lean();
  res.json(runs);
}

async function getRun(req, res) {
  const run = await Run.findById(req.params.id).lean();
  if (!run) {
    return res.status(404).json({ error: 'Run not found' });
  }
  const steps = await require('../models/Step').find({ runId: run._id }).sort({ createdAt: 1 }).lean();
  res.json({ ...run, steps });
}

async function createRun(req, res) {
  const workflow = await Workflow.findById(req.body.workflowId);
  if (!workflow || workflow.status !== 'published' || !workflow.publishedDefinition) {
    return res.status(400).json({ error: 'workflow_not_published' });
  }

  const run = await Run.create({
    workflowId: workflow._id,
    definitionSnapshot: workflow.publishedDefinition,
    currentNodeId: workflow.publishedDefinition.nodes?.[0]?.id || null,
    input: req.body.input || {},
    triggeredBy: normalizeTriggeredBy(req.body.triggeredBy),
    status: 'queued',
    lockedAt: null,
    lockedBy: null
  });

  res.status(201).json(run);
}

async function cancelRun(req, res) {
  const run = await Run.findById(req.params.id);
  if (!run) {
    return res.status(404).json({ error: 'Run not found' });
  }

  if (['succeeded', 'failed', 'cancelled'].includes(run.status)) {
    return res.status(400).json({ error: 'run_already_finished' });
  }

  run.status = 'cancelled';
  run.failureReason = 'cancelled_by_user';
  run.finishedAt = new Date();
  run.lockedBy = null;
  run.lockedAt = null;
  await run.save();
  res.json(run);
}

module.exports = { listRuns, getRun, createRun, cancelRun };