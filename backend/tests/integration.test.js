const test = require('node:test');
const assert = require('node:assert/strict');

// Ensure env vars so connectDatabase installs memory fallback when Mongo unreachable
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/relay-test';
process.env.RELAY_API_TOKEN = process.env.RELAY_API_TOKEN || 'test-token';

const { connectDatabase } = require('../src/config/db');
const { validateWorkflowDefinition } = require('../src/engine/validator');
const { renderTemplate, resolveParams, evaluateCondition } = require('../src/engine/runner');
const { compileWorkflowFromDescription } = require('../src/engine/nlCompiler');
const { createIdempotencyKey } = require('../src/utils/idempotencyKey');
const { processRun } = require('../src/engine/worker');
const { createRun } = require('../src/controllers/runs.controller');
const Workflow = require('../src/models/Workflow');
const Run = require('../src/models/Run');
const Approval = require('../src/models/Approval');

const aiAdapter = require('../src/adapters/aiAdapter');

test.before(async () => {
  await connectDatabase();
});

test('run creation only preserves server-safe trigger provenance and ignores worker lock overrides', async () => {
  const wfDef = { name: 'wf', nodes: [{ id: 'n1', type: 'delay', params: { ms: 0 } }], limits: { maxSteps: 10 } };
  const workflow = await Workflow.create({
    name: 'wf',
    workflowKey: 'wf-trigger-safe',
    status: 'published',
    publishedDefinition: wfDef
  });

  const req = {
    body: {
      workflowId: workflow._id,
      input: { orderId: 'o-1' },
      triggeredBy: 'rogue-source',
      status: 'running',
      lockedBy: 'attacker',
      lockedAt: new Date('2026-01-01T00:00:00.000Z')
    }
  };
  const res = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    }
  };

  await createRun(req, res);

  const created = await Run.findById(res.payload._id);
  assert.equal(created.triggeredBy, 'manual');
  assert.equal(created.status, 'queued');
  assert.ok(created.lockedBy === null || created.lockedBy === undefined);
  assert.ok(created.lockedAt === null || created.lockedAt === undefined);
});

test('memory fallback preserves mixed $or semantics and strict null matching', async () => {
  const wfDef = { name: 'wf', nodes: [{ id: 'n1', type: 'delay', params: { ms: 0 } }], limits: { maxSteps: 10 } };
  const workflow = await Workflow.create({
    name: 'wf',
    workflowKey: 'wf-query-semantic',
    status: 'published',
    publishedDefinition: wfDef
  });

  await Run.create({
    workflowId: workflow._id,
    definitionSnapshot: wfDef,
    currentNodeId: 'n1',
    input: {},
    status: 'queued',
    priority: 'high'
  });

  await Run.create({
    workflowId: workflow._id,
    definitionSnapshot: wfDef,
    currentNodeId: 'n2',
    input: {},
    status: 'queued',
    assignee: 'me'
  });

  await Run.create({
    workflowId: workflow._id,
    definitionSnapshot: wfDef,
    currentNodeId: 'n1',
    input: {},
    status: 'failed',
    failureReason: 'boom'
  });

  const mixed = await Run.find({
    workflowId: workflow._id,
    status: 'queued',
    $or: [{ priority: 'high' }, { assignee: 'me' }]
  }).sort({ createdAt: 1 }).lean();

  assert.equal(mixed.length, 2);

  const nullMatch = await Run.find({ workflowId: workflow._id, status: null }).sort({ createdAt: 1 }).lean();
  assert.deepEqual(nullMatch, []);
});

test('publish validation catches errors and accepts valid definition', () => {
  const invalid = { name: '', nodes: [] };
  const errors = validateWorkflowDefinition(invalid);
  assert.ok(Array.isArray(errors) && errors.length > 0);

  const valid = { name: 'ok', nodes: [{ id: 'n1', type: 'delay', params: { ms: 1 } }] };
  const noErrors = validateWorkflowDefinition(valid);
  assert.equal(noErrors.length, 0);
});

test('template resolution and condition evaluation', () => {
  const context = { trigger: { body: { x: 5 } }, nodes: { n1: { output: { val: 2 } } } };
  const rendered = renderTemplate('value: {{trigger.body.x}} {{nodes.n1.output.val}}', context);
  assert.equal(rendered, 'value: 5 2');

  const resolved = resolveParams({ a: '{{trigger.body.x}}', b: ['{{nodes.n1.output.val}}'] }, context);
  assert.deepEqual(resolved, { a: '5', b: ['2'] });

  assert.equal(evaluateCondition("{{trigger.body.x}} > 2", context), true);
});

test('NL compiler produces valid draft workflows and refuses unsupported requests', () => {
  const supported = compileWorkflowFromDescription('When a refund request comes in through a webhook, have AI summarize the request, then get a manager\'s sign-off, then issue the refund on the order, then email the customer that it is done.');
  assert.equal(supported.ok, true);
  assert.equal(supported.trigger, 'webhook');
  assert.ok(supported.workflow.nodes.some((node) => node.type === 'approval'));
  assert.ok(supported.workflow.nodes.some((node) => node.type === 'order_action'));
  assert.ok(supported.workflow.nodes.some((node) => node.type === 'notify'));
  const errors = validateWorkflowDefinition(supported.workflow);
  assert.deepEqual(errors, []);

  const refused = compileWorkflowFromDescription('Watch my inbox and when the CEO replies to my budget email, automatically publish her reply as a post on the company blog.');
  assert.equal(refused.ok, false);
  assert.match(refused.explanation, /unsupported/i);
});

test('AI schema enforcement retries then succeeds when adapter provides valid output', async () => {
  // stub aiAdapter.complete to return invalid first, then valid
  let calls = 0;
  aiAdapter.complete = async (prompt, schema) => {
    calls += 1;
    if (calls === 1) {
      return { output: { unexpected: true }, tokens: { prompt: 1, completion: 1 } };
    }
    return { output: { foo: 'bar' }, tokens: { prompt: 1, completion: 2 } };
  };

  // clear runner from require cache and re-require to pick up the stubbed adapter
  delete require.cache[require.resolve('../src/engine/runner')];
  const { executeNode } = require('../src/engine/runner');

  const node = { id: 'ai1', type: 'ai', params: { prompt: 'hi', schema: { type: 'object', properties: { foo: { type: 'string' } }, required: ['foo'] } } };
  const run = { _id: 'run-test', currentStepCount: 0 };
  const ctx = { trigger: { body: {} }, nodes: {} };

  const res = await executeNode(run, node, ctx);
  assert.ok(res.output && res.tokens);
  assert.equal(res.output.foo, 'bar');
});

test('idempotency key is stable across retries for the same run and node', () => {
  const k1 = createIdempotencyKey('r1', 'n1', 1);
  const k2 = createIdempotencyKey('r1', 'n1', 1);
  const k3 = createIdempotencyKey('r1', 'n2', 1);
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
});

test('memory fallback model instances support lean serialization', async () => {
  const workflow = await Workflow.create({ name: 'lean-test', workflowKey: 'wf-lean-test', status: 'draft', nodes: [], edges: [], limits: { maxSteps: 10 } });
  const fetched = await Workflow.findById(workflow._id);

  assert.equal(typeof fetched.lean, 'function');
  const plain = fetched.lean();
  assert.equal(plain._id, workflow._id);
  assert.equal(plain.name, 'lean-test');

  const object = fetched.toObject();
  assert.equal(object.workflowKey, 'wf-lean-test');
});

test('approval bypass prevention: order_action without approval fails', async () => {
  // create a workflow with an order_action as first node
  const wfDef = { name: 'wf', nodes: [{ id: 'n1', type: 'order_action', params: { action: 'ship', orderId: 'o1' }, next: null }], limits: { maxSteps: 10 } };
  const wf = await Workflow.create({ name: 'wf', workflowKey: 'wf-approval', status: 'published', publishedDefinition: wfDef });
  const run = await Run.create({ workflowId: wf._id, definitionSnapshot: wfDef, currentNodeId: 'n1', input: {}, status: 'running' });

  await processRun(run);
  const fresh = await Run.findById(run._id);
  assert.equal(fresh.status, 'failed');
  assert.ok(fresh.failureReason && fresh.failureReason.includes('approval_required'));
});

test('step cap is enforced', async () => {
  const wfDef = { name: 'loop', nodes: [{ id: 'n1', type: 'delay', params: { ms: 0 }, next: 'n1' }], limits: { maxSteps: 1 } };
  const wf = await Workflow.create({ name: 'loop', workflowKey: 'wf-loop', status: 'published', publishedDefinition: wfDef });
  const run = await Run.create({ workflowId: wf._id, definitionSnapshot: wfDef, currentNodeId: 'n1', input: {}, status: 'running' });

  await processRun(run);
  const fresh = await Run.findById(run._id);
  assert.equal(fresh.status, 'failed');
  assert.equal(fresh.failureReason, 'step_cap_exceeded');
});
