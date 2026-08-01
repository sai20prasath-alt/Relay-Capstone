const Workflow = require('../models/Workflow');
const Run = require('../models/Run');
const { verifyWebhookSecret } = require('../middleware/webhookSecret');

async function triggerWorkflow(req, res) {
  const workflow = await Workflow.findById(req.params.id);
  if (!workflow || workflow.status !== 'published' || !workflow.publishedDefinition) {
    return res.status(400).json({ error: 'workflow_not_published' });
  }

  const secret = req.headers['x-relay-secret'];
  if (!verifyWebhookSecret(workflow, secret)) {
    return res.status(401).json({ error: 'invalid_webhook_secret' });
  }

  const run = await Run.create({
    workflowId: workflow._id,
    definitionSnapshot: workflow.publishedDefinition,
    currentNodeId: workflow.publishedDefinition.nodes?.[0]?.id || null,
    input: req.body || {},
    triggeredBy: 'webhook',
    status: 'queued',
    lockedAt: null,
    lockedBy: null
  });

  res.status(201).json(run);
}

module.exports = { triggerWorkflow };