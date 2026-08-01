const fs = require('fs');
const path = require('path');
const Workflow = require('../models/Workflow');

async function seedWorkflows() {
  const dataPath = path.resolve(__dirname, '../../../data/seed_workflows.json');
  if (!fs.existsSync(dataPath)) {
    return;
  }

  const seedDefinitions = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  for (const definition of seedDefinitions) {
    const publishedDefinition = {
      name: definition.name,
      nodes: definition.nodes || [],
      edges: definition.edges || [],
      limits: definition.limits || { maxSteps: 50 }
    };
    const existing = await Workflow.findOne({ workflowKey: definition.workflowKey });
    if (existing) {
      await Workflow.updateOne(
        { _id: existing._id },
        {
          $set: {
            name: definition.name,
            nodes: definition.nodes || [],
            edges: definition.edges || [],
            limits: definition.limits || { maxSteps: 50 },
            status: 'published',
            publishedDefinition,
            validationErrors: []
          }
        }
      );
      continue;
    }

    await Workflow.create({
      name: definition.name,
      workflowKey: definition.workflowKey,
      status: 'published',
      nodes: definition.nodes || [],
      edges: definition.edges || [],
      limits: definition.limits || { maxSteps: 50 },
      publishedDefinition,
      validationErrors: [],
      version: 1,
      publishedAt: new Date()
    });
  }
}

module.exports = { seedWorkflows };
