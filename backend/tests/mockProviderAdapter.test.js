const test = require('node:test');
const assert = require('node:assert/strict');
const { complete } = require('../src/adapters/mockProviderAdapter');

test('mock provider preserves the full prompt when the ticket prefix is not a single leading segment', async () => {
  const result = await complete(
    'Please refund my order ticket: broken product',
    { properties: { category: { type: 'string' } } }
  );

  assert.equal(result.output.category, 'refund');
});

test('mock provider classifies a strict ticket payload using the ticket body only', async () => {
  const result = await complete(
    'ticket: this product is broken',
    { properties: { category: { type: 'string' } } }
  );

  assert.equal(result.output.category, 'bug');
});
