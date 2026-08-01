const fs = require('fs');
const path = require('path');
const Workflow = require('../models/Workflow');
const { validateWorkflowDefinition } = require('../engine/validator');

function buildSeedDefinition(definition) {
  return {
    name: definition.name,
    workflowKey: definition.workflowKey || '',
    status: definition.status === 'published' ? 'published' : 'draft',
    nodes: Array.isArray(definition.nodes) ? definition.nodes : [],
    edges: Array.isArray(definition.edges) ? definition.edges : [],
    limits: definition.limits || { maxSteps: 50 }
  };
}

function buildPublishedSnapshot(definition, version) {
  return {
    name: definition.name,
    nodes: Array.isArray(definition.nodes) ? definition.nodes : [],
    edges: Array.isArray(definition.edges) ? definition.edges : [],
    limits: definition.limits || { maxSteps: 50 },
    version
  };
}

async function seedWorkflows() {
  const dataPath = path.resolve(__dirname, '../../../data/seed_workflows.json');
  if (!fs.existsSync(dataPath)) {
    return;
  }

  const seedDefinitions = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  for (const definition of seedDefinitions) {
    const normalizedDefinition = buildSeedDefinition(definition);
    const validationErrors = validateWorkflowDefinition(normalizedDefinition);
    const existing = await Workflow.findOne({ workflowKey: normalizedDefinition.workflowKey });
    const version = typeof definition.version === 'number'
      ? definition.version
      : (existing?.version ?? 0);
    const canPublish = normalizedDefinition.status === 'published' && validationErrors.length === 0;
    const publishedDefinition = canPublish
      ? buildPublishedSnapshot(normalizedDefinition, version)
      : null;
    const publishedAt = canPublish && definition.publishedAt
      ? new Date(definition.publishedAt)
      : null;

    const workflowPayload = {
      name: normalizedDefinition.name,
      workflowKey: normalizedDefinition.workflowKey,
      status: normalizedDefinition.status,
      nodes: normalizedDefinition.nodes,
      edges: normalizedDefinition.edges,
      limits: normalizedDefinition.limits,
      version,
      validationErrors,
      publishedDefinition,
      publishedAt
    };

    if (existing) {
      await Workflow.updateOne(
        { _id: existing._id },
        {
          $set: workflowPayload
        }
      );
      continue;
    }

    await Workflow.create(workflowPayload);
  }
}

module.exports = { seedWorkflows };
