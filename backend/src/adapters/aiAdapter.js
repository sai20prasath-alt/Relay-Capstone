const { AI_PROVIDER } = require('../config/env');
const mockProviderAdapter = require('./mockProviderAdapter');

async function complete(prompt, schema) {
  if (AI_PROVIDER === 'mock') {
    return mockProviderAdapter.complete(prompt, schema);
  }
  throw new Error(`Unsupported AI_PROVIDER: ${AI_PROVIDER}`);
}

module.exports = { complete };