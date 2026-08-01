const Ajv = require('ajv');
const { createIdempotencyKey } = require('../utils/idempotencyKey');
const { complete } = require('../adapters/aiAdapter');
const { log } = require('../utils/logger');
const { MOCK_WORLD_BASE_URL, DEFAULT_MAX_STEPS } = require('../config/env');

const ajv = new Ajv({ strict: false });

async function executeNode(run, node, context) {
  const result = { output: null, tokens: null, status: 'succeeded' };
  const params = resolveParams(node.params, context);

  switch (node.type) {
    case 'http_request':
      result.output = await executeHttpRequest(run, node.id, params);
      break;
    case 'condition': {
      const expression = typeof params.expression === 'string'
        ? params.expression
        : String(params.expression ?? '');
      result.output = { result: evaluateCondition(expression, context) };
      break;
    }
    case 'delay':
      result.output = await executeDelay(params.ms);
      break;
    case 'notify':
      result.output = await executeNotify(run, node.id, params);
      break;
    case 'order_action':
      result.output = await executeOrderAction(run, node.id, params);
      break;
    case 'ai':
      ({ output: result.output, tokens: result.tokens } = await executeAi(node, params, context));
      break;
    case 'approval':
      result.output = { decision: 'pending' };
      break;
    default:
      throw new Error(`Unsupported node type ${node.type}`);
  }

  return result;
}

function hasHeader(headers, headerName) {
  const lower = String(headerName).toLowerCase();
  return Object.keys(headers || {}).some((name) => String(name).toLowerCase() === lower);
}

function isMutatingMethod(method) {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(method || '').toUpperCase());
}

function resolveParams(params, context) {
  const resolved = {};
  for (const [key, value] of Object.entries(params || {})) {
    if (key === 'expression' && typeof value === 'string') {
      resolved[key] = value;
      continue;
    }
    if (typeof value === 'string') {
      resolved[key] = renderTemplate(value, context);
      continue;
    }
    if (Array.isArray(value)) {
      resolved[key] = value.map((item) => (typeof item === 'string' ? renderTemplate(item, context) : item));
      continue;
    }
    if (typeof value === 'object' && value !== null) {
      resolved[key] = resolveParams(value, context);
      continue;
    }
    resolved[key] = value;
  }
  return resolved;
}

function renderTemplate(template, context) {
  return template.replace(/{{\s*([^\s{}]+)\s*}}/g, (_, path) => {
    const value = getPathValue(context, path);
    return value == null ? '' : String(value);
  });
}

function getPathValue(obj, path) {
  const keys = path.split('.');
  let current = obj;
  for (const key of keys) {
    if (current == null) return undefined;
    current = current[key];
  }
  return current;
}

function evaluateCondition(expression, context) {
  const normalized = expression.replace(/\{\{\s*([^\s{}]+)\s*\}\}/g, (_, path) => {
    const value = getPathValue(context, path);
    if (value === undefined || value === null) return 'undefined';
    if (typeof value === 'string') return `'${String(value).replace(/'/g, "\\'")}'`;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return JSON.stringify(value);
  });
  const compiled = new Function('context', `with (context) { return (${normalized}); }`);
  return Boolean(compiled(context));
}

async function executeHttpRequest(run, nodeId, params) {
  const method = String(params.method || 'GET').toUpperCase();
  const headers = { ...(params.headers || {}) };
  let idempotencyKey = null;

  if (isMutatingMethod(method) && !hasHeader(headers, 'Idempotency-Key')) {
    // Stable across retries/restarts for the same run+node.
    idempotencyKey = createIdempotencyKey(run._id, nodeId, 'http_request_mutation');
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const response = await fetch(params.url, {
    method,
    headers,
    body: params.body ? JSON.stringify(params.body) : undefined
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`HTTP request failed with status ${response.status}: ${body}`);
  }
  const body = await response.json().catch(() => null);
  return { status: response.status, body, idempotencyKey };
}

async function executeDelay(ms) {
  await new Promise((resolve) => setTimeout(resolve, Number(ms) || 0));
  return {};
}

async function executeNotify(run, nodeId, params) {
  const idempotencyKey = createIdempotencyKey(run._id, nodeId, run.currentStepCount + 1);
  const url = `${MOCK_WORLD_BASE_URL.replace(/\/$/, '')}/notify`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey
    },
    body: JSON.stringify(params)
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Notify failed with status ${response.status}: ${body}`);
  }

  return response.json();
}

async function executeOrderAction(run, nodeId, params) {
  const idempotencyKey = createIdempotencyKey(run._id, nodeId, run.currentStepCount + 1);
  const url = `${MOCK_WORLD_BASE_URL.replace(/\/$/, '')}/order-action`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey
    },
    body: JSON.stringify(params)
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Order action failed with status ${response.status}: ${body}`);
  }

  return response.json();
}

async function executeAi(node, params, context) {
  const prompt = params.prompt;
  const schema = params.schema;
  const result = await complete(prompt, schema);
  const validate = ajv.compile(schema);
  const valid = validate(result.output);
  if (!valid) {
    if (node._aiAttemptedRetry) {
      throw new Error(`AI output failed schema validation: ${ajv.errorsText(validate.errors)}`);
    }
    log('warn', 'AI output invalid, retrying once', validate.errors);
    node._aiAttemptedRetry = true;
    return executeAi(node, params, context);
  }
  return result;
}

module.exports = { executeNode, resolveParams, renderTemplate, getPathValue, evaluateCondition };