const { MOCK_PROVIDER_BASE_URL } = require('../config/env');

function classifySupportText(text) {
  const lowered = String(text || '').toLowerCase();
  if (lowered.includes('refund') || lowered.includes('money back')) {
    return 'refund';
  }
  if (lowered.includes('broken') || lowered.includes('bug') || lowered.includes('error')) {
    return 'bug';
  }
  return 'question';
}

function classifySupportTicket(prompt) {
  const promptText = String(prompt || '').trim();
  const ticketPrefixPattern = /^ticket:\s*/i;
  const ticketMatchCount = (promptText.match(/ticket:\s*/gi) || []).length;

  if (ticketMatchCount !== 1 || !ticketPrefixPattern.test(promptText)) {
    return classifySupportText(promptText);
  }

  const ticketText = promptText.replace(ticketPrefixPattern, '').trim();
  return classifySupportText(ticketText);
}

function buildOutputForSchema(prompt, schema) {
  const properties = (schema || {}).properties || {};
  const output = {};
  if (Object.prototype.hasOwnProperty.call(properties, 'category')) {
    output.category = classifySupportTicket(prompt);
  }

  for (const [key, spec] of Object.entries(properties)) {
    if (Object.prototype.hasOwnProperty.call(output, key)) {
      continue;
    }

    const specType = spec?.type;
    if (specType === 'string') {
      output[key] = 'mock-value';
    } else if (specType === 'number') {
      output[key] = 0;
    } else if (specType === 'boolean') {
      output[key] = false;
    } else {
      output[key] = null;
    }
  }

  return output;
}

async function complete(prompt, schema) {
  const url = `${MOCK_PROVIDER_BASE_URL.replace(/\/$/, '')}/complete`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, schema })
    });

    if (!response.ok) {
      throw new Error(`AI provider failed: ${response.status}`);
    }

    const payload = await response.json();
    if (payload && payload.output) {
      return payload;
    }
  } catch (error) {
    // Fall back to a deterministic local result so the workflow can still run in demo mode.
  }

  const output = buildOutputForSchema(prompt, schema);
  return {
    output,
    tokens: {
      prompt: Math.max(1, String(prompt || '').split(/\s+/).filter(Boolean).length),
      completion: Math.max(1, JSON.stringify(output).split(/\s+/).filter(Boolean).length)
    }
  };
}

module.exports = { complete };