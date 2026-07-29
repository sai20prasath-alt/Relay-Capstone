const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

async function waitForHealth(port, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      if (response.ok) {
        return true;
      }
    } catch (error) {
      // wait and retry
    }
    await delay(200);
  }
  return false;
}

test('mock world accepts admin config for failure injection', async () => {
  const root = path.resolve(__dirname, '../..');
  const pythonCommand = process.platform === 'win32' ? 'python' : 'python3';
  const proc = spawn(pythonCommand, ['scripts/mock_world.py', '--port', '5008'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    const ready = await waitForHealth(5008, 10000);
    assert.equal(ready, true);

    const response = await fetch('http://127.0.0.1:5008/admin/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'down' })
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.mode, 'down');
  } finally {
    proc.kill('SIGTERM');
    await delay(500);
  }
});
