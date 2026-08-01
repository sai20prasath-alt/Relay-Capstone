const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateCondition, executeNode } = require('../src/engine/runner');
const { buildContext } = require('../src/engine/worker');

test('evaluateCondition resolves templated values before comparing', () => {
  const context = {
    trigger: { body: { message: 'Please refund my order' } },
    nodes: {
      classify: { output: { category: 'refund' } }
    }
  };

  assert.equal(evaluateCondition("{{nodes.classify.output.category}} === 'refund'", context), true);
  assert.equal(evaluateCondition("{{nodes.classify.output.category}} === 'bug'", context), false);
});

test('condition nodes execute with the resolved runtime expression path', async () => {
  const run = { _id: 'run-condition', currentStepCount: 0 };
  const node = {
    id: 'cond1',
    type: 'condition',
    params: {
      expression: "{{trigger.body.message}} === 'refund'"
    }
  };
  const context = {
    trigger: { body: { message: 'refund' } },
    nodes: {}
  };

  const result = await executeNode(run, node, context);

  assert.deepEqual(result.output, { result: true });
});

test('buildContext preserves multiple step outputs in node context shape', () => {
  const run = { input: { orderId: 'o-123' } };
  const stepOutputs = {
    classify: { category: 'refund' },
    validate: { ok: true }
  };

  const context = buildContext(run, stepOutputs);

  assert.deepEqual(context.trigger, { body: { orderId: 'o-123' } });
  assert.deepEqual(context.nodes, {
    classify: { output: { category: 'refund' } },
    validate: { output: { ok: true } }
  });
});
