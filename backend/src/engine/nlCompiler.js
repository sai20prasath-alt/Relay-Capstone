const { loadNodeCatalog } = require('../loaders/nodeCatalog');
const { validateWorkflowDefinition } = require('./validator');

function buildNode(id, type, params) {
  return { id, type, params };
}

function inferTrigger(description) {
  const lower = description.toLowerCase();
  if (lower.includes('every ') || lower.includes('morning') || lower.includes('monday') || lower.includes('daily') || lower.includes('everyday') || lower.includes('schedule')) {
    return 'schedule';
  }
  if (lower.includes('manual') || lower.includes('trigger this manually')) {
    return 'manual';
  }
  return 'webhook';
}

function inferNodeTypes(description) {
  const lower = description.toLowerCase();
  const types = new Set();

  if (lower.includes('http') || lower.includes('api') || lower.includes('status') || lower.includes('endpoint') || lower.includes('fetch') || lower.includes('poll')) {
    types.add('http_request');
  }
  if (lower.includes('if ') || lower.includes('otherwise') || lower.includes('else') || lower.includes('condition') || lower.includes('over ') || lower.includes('greater than') || lower.includes('less than') || lower.includes('greater') || lower.includes('larger') || lower.includes('urgent') || lower.includes('until') || lower.includes('status is') || lower.includes('shipped')) {
    types.add('condition');
  }
  if (lower.includes('wait') || lower.includes('delay') || lower.includes('hour') || lower.includes('day') || lower.includes('minute') || lower.includes('minutes')) {
    types.add('delay');
  }
  if (lower.includes('email') || lower.includes('notify') || lower.includes('channel') || lower.includes('alert') || lower.includes('message') || lower.includes('post') || lower.includes('send')) {
    types.add('notify');
  }
  if (lower.includes('ai') || lower.includes('summarize') || lower.includes('classify') || lower.includes('judge') || lower.includes('summary') || lower.includes('sentiment') || lower.includes('urgent')) {
    types.add('ai');
  }
  if (lower.includes('approval') || lower.includes('manager') || lower.includes('sign-off') || lower.includes('supervisor') || lower.includes('human') || lower.includes('without any human') || lower.includes('human involvement')) {
    types.add('approval');
  }
  if (lower.includes('refund') || lower.includes('order') || lower.includes('ship') || lower.includes('replacement')) {
    types.add('order_action');
  }

  return Array.from(types);
}

function buildWorkflowFromDescription(description) {
  const lower = description.toLowerCase();
  const trigger = inferTrigger(description);
  const inferredTypes = inferNodeTypes(description);

  const unsupportedSignals = ['postgres', 'salesforce', 'crm', 'telephony', 'transcribe', 'sms', 'inbox', 'blog', 'cms', 'phone support', 'phone line'];
  if (unsupportedSignals.some((signal) => lower.includes(signal))) {
    return {
      ok: false,
      explanation: 'Unsupported request: the catalog does not include the required capabilities for this workflow.',
      trigger
    };
  }

  const allowedTypes = new Set(Object.keys(loadNodeCatalog()));
  const unsupported = inferredTypes.filter((type) => !allowedTypes.has(type));
  if (unsupported.length > 0) {
    return {
      ok: false,
      explanation: `Unsupported request: the catalog cannot express ${unsupported.join(', ')}.`,
      trigger
    };
  }

  if (inferredTypes.length === 0) {
    return {
      ok: false,
      explanation: 'Unsupported request: no supported node types were inferred from the description.',
      trigger
    };
  }

  const nodes = [];
  const edges = [];

  function addNode(type, params) {
    const id = `${type}${nodes.length + 1}`;
    const node = buildNode(id, type, params);
    nodes.push(node);
    return node;
  }

  const nodeOrder = [];
  const preferred = ['http_request', 'ai', 'delay', 'condition', 'approval', 'order_action', 'notify'];
  for (const type of preferred) {
    if (inferredTypes.includes(type)) {
      nodeOrder.push(type);
    }
  }
  if (nodeOrder.length === 0) {
    nodeOrder.push(inferredTypes[0]);
  }

  const nodeMap = new Map();
  let previousNode = null;

  nodeOrder.forEach((type, index) => {
    const node = addNode(type, createParams(type, description));
    nodeMap.set(type, node);
    if (previousNode) {
      previousNode.next = node.id;
    }
    previousNode = node;

    if (type === 'condition' && index < nodeOrder.length - 1) {
      const nextNode = nodeOrder[index + 1];
      node.next = { on_true: nodeMap.get(nextNode)?.id || `${nextNode}${nodes.length}` , on_false: nodeMap.get(nextNode)?.id || `${nextNode}${nodes.length}` };
    }
  });

  nodes.forEach((node, index) => {
    if (!node.next && index < nodes.length - 1) {
      node.next = nodes[index + 1].id;
    }
  });

  const workflow = {
    name: `Compiled workflow for ${description.slice(0, 40)}`,
    nodes,
    edges,
    limits: { maxSteps: 50 }
  };

  const validationErrors = validateWorkflowDefinition(workflow);
  if (validationErrors.length > 0) {
    return {
      ok: false,
      explanation: 'Unsupported request: the generated workflow did not pass validation.',
      trigger,
      validationErrors
    };
  }

  return { ok: true, trigger, workflow };
}

function createParams(type, description) {
  const lower = description.toLowerCase();
  switch (type) {
    case 'http_request':
      return { url: 'https://example.test/health', method: 'GET' };
    case 'condition':
      return { expression: '{{trigger.body.amount}} > 100' };
    case 'delay':
      return { ms: 1000 };
    case 'notify':
      return { channel: '#support', to: 'ops@example.com', message: 'Workflow notification' };
    case 'ai':
      return { prompt: description, schema: { type: 'object', properties: { summary: { type: 'string' } }, required: ['summary'] } };
    case 'approval':
      return { message: 'Please approve this action.' };
    case 'order_action':
      return { action: 'refund', orderId: '{{trigger.body.order_id}}' };
    default:
      return {};
  }
}

function compileWorkflowFromDescription(description) {
  if (!description || typeof description !== 'string' || !description.trim()) {
    return {
      ok: false,
      explanation: 'Unsupported request: a non-empty description is required.',
      trigger: 'webhook'
    };
  }

  return buildWorkflowFromDescription(description);
}

module.exports = { compileWorkflowFromDescription, inferTrigger, inferNodeTypes };
