const fs = require('fs');
const path = require('path');

const payloadsPath = path.resolve(__dirname, '../../../data/sample_payloads.jsonl');
let payloads = null;

function loadSamplePayloads() {
  if (payloads) return payloads;
  payloads = [];
  if (!fs.existsSync(payloadsPath)) return payloads;

  const lines = fs.readFileSync(payloadsPath, 'utf8').split(/\r?\n/).filter(Boolean);
  for (const line of lines) {
    try {
      payloads.push(JSON.parse(line));
    } catch (e) {
      // ignore parse errors per-line
      continue;
    }
  }
  return payloads;
}

function getSamplePayloads() {
  return payloads || loadSamplePayloads();
}

module.exports = { loadSamplePayloads, getSamplePayloads };
