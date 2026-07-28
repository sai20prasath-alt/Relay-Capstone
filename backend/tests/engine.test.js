const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateCondition } = require('../src/engine/runner');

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
