const { getNodeDefinition } = require('../loaders/nodeCatalog');

function validateWorkflowDefinition(definition) {
  const errors = [];
  const nodes = definition.nodes || [];
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  if (!definition.name || typeof definition.name !== 'string') {
    errors.push('Workflow must have a non-empty name');
  }

  if (!Array.isArray(nodes) || nodes.length === 0) {
    errors.push('Workflow must contain at least one node');
  }

  for (const node of nodes) {
    if (!node.id || typeof node.id !== 'string') {
      errors.push('Each node must have an id');
      continue;
    }

    const nodeDef = getNodeDefinition(node.type);
    if (!nodeDef) {
      errors.push(`Unknown node type: ${node.type}`);
      continue;
    }

    if (!node.params || typeof node.params !== 'object') {
      errors.push(`Node ${node.id} must include params object`);
      continue;
    }

    for (const [paramName, paramSpec] of Object.entries(nodeDef.params || {})) {
      if (paramSpec.required && node.params[paramName] == null) {
        errors.push(`Node ${node.id} is missing required param ${paramName}`);
      }
    }

    const next = node.next;
    if (next === undefined || next === null) {
      continue;
    }

    if (typeof next === 'string') {
      if (!nodeById.has(next)) {
        errors.push(`Node ${node.id} points to unknown next node ${next}`);
      }
    } else if (typeof next === 'object') {
      for (const [outcome, nextId] of Object.entries(next)) {
        if (!nodeById.has(nextId)) {
          errors.push(`Node ${node.id} has invalid branch target ${nextId} for ${outcome}`);
        }
      }
    } else {
      errors.push(`Node ${node.id} has invalid next field`);
    }
  }

  // Detect unreachable nodes.
  const visited = new Set();
  function visit(nodeId) {
    if (!nodeId || visited.has(nodeId)) return;
    visited.add(nodeId);
    const node = nodeById.get(nodeId);
    if (!node) return;
    const next = node.next;
    if (typeof next === 'string') {
      visit(next);
    } else if (typeof next === 'object' && next !== null) {
      Object.values(next).forEach(visit);
    }
  }

  if (nodes.length > 0) {
    visit(nodes[0].id);
  }

  for (const node of nodes) {
    if (!visited.has(node.id)) {
      errors.push(`Node ${node.id} is unreachable`);
    }
  }

  return errors;
}

module.exports = { validateWorkflowDefinition };