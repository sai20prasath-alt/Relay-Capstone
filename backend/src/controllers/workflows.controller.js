const Workflow = require('../models/Workflow');
const Run = require('../models/Run');
const { validateWorkflowDefinition } = require('../engine/validator');
const { verifyWebhookSecret } = require('../middleware/webhookSecret');

async function listWorkflows(req, res) {
  const workflows = await Workflow.find({}).lean();
  res.json(workflows);
}

async function createWorkflow(req, res) {
  const workflow = await Workflow.create({
    name: req.body.name || 'Untitled workflow',
    workflowKey: req.body.workflowKey || '',
    nodes: req.body.nodes || [],
    edges: req.body.edges || [],
    limits: req.body.limits || { maxSteps: 50 }
  });
  res.status(201).json(workflow);
}

async function publishWorkflow(req, res) {
  const workflow = await Workflow.findById(req.params.id);
  if (!workflow) {
    return res.status(404).json({ error: 'Workflow not found' });
  }

  const definition = {
    name: workflow.name,
    nodes: workflow.nodes,
    edges: workflow.edges,
    limits: workflow.limits
  };
  const validationErrors = validateWorkflowDefinition(definition);
  workflow.validationErrors = validationErrors;

  if (validationErrors.length > 0) {
    workflow.status = 'draft';
    await workflow.save();
    return res.status(400).json({ error: 'validation_failed', details: validationErrors });
  }

  workflow.status = 'published';
  workflow.version += 1;
  workflow.publishedAt = new Date();
  workflow.publishedDefinition = definition;
  await workflow.save();
  res.json(workflow);
}

async function getWorkflow(req, res) {
  const workflow = await Workflow.findById(req.params.id).lean();
  if (!workflow) {
    return res.status(404).json({ error: 'Workflow not found' });
  }
  res.json(workflow);
}

async function updateWorkflow(req, res) {
  const workflow = await Workflow.findById(req.params.id);
  if (!workflow) {
    return res.status(404).json({ error: 'Workflow not found' });
  }

  if (workflow.status === 'published') {
    return res.status(400).json({ error: 'workflow_is_published' });
  }

  if (req.body.name != null) {
    workflow.name = req.body.name;
  }
  if (req.body.workflowKey != null) {
    workflow.workflowKey = req.body.workflowKey;
  }
  if (req.body.nodes != null) {
    workflow.nodes = req.body.nodes;
  }
  if (req.body.edges != null) {
    workflow.edges = req.body.edges;
  }
  if (req.body.limits != null) {
    workflow.limits = req.body.limits;
  }

  await workflow.save();
  res.json(workflow);
}

async function deleteWorkflow(req, res) {
  const workflow = await Workflow.findById(req.params.id);
  if (!workflow) {
    return res.status(404).json({ error: 'Workflow not found' });
  }

  const activeRun = await Run.findOne({
    workflowId: workflow._id,
    status: { $in: ['queued', 'running', 'waiting_approval'] }
  });
  if (activeRun) {
    return res.status(400).json({ error: 'workflow_has_active_runs' });
  }

  await Workflow.deleteOne({ _id: workflow._id });
  res.status(204).send();
}

module.exports = {
  listWorkflows,
  createWorkflow,
  publishWorkflow,
  getWorkflow,
  updateWorkflow,
  deleteWorkflow
};