import { useState } from 'react';
import { createRun, triggerWebhook } from '../api/client';

const initialPayload = '{\n  "message": "",\n  "orderId": "",\n  "amount": 0\n}';

export default function TriggerPanel({ workflow }) {
  const [mode, setMode] = useState('manual');
  const [payloadText, setPayloadText] = useState(initialPayload);
  const [secret, setSecret] = useState('');
  const [status, setStatus] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    let payload;
    try {
      payload = JSON.parse(payloadText || '{}');
    } catch {
      setStatus('Payload must be valid JSON.');
      return;
    }

    try {
      const run = mode === 'manual'
        ? await createRun({ workflowId: workflow._id, input: payload })
        : await triggerWebhook(workflow._id, payload, secret.trim());
      setStatus(`Run queued: ${run._id}`);
    } catch (error) {
      setStatus(error.message || 'Trigger failed');
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ border: '1px solid #ddd', borderRadius: 8, padding: 16, margin: '16px 0' }}>
      <h2 style={{ marginTop: 0 }}>Trigger workflow</h2>
      <label>
        Mode{' '}
        <select value={mode} onChange={(event) => setMode(event.target.value)}>
          <option value="manual">Manual API trigger</option>
          <option value="webhook">Webhook trigger</option>
        </select>
      </label>
      {mode === 'webhook' && (
        <label style={{ display: 'block', marginTop: 12 }}>
          X-Relay-Secret
          <input
            type="password"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            placeholder="Webhook secret"
            required
            style={{ display: 'block', width: '100%', maxWidth: 520 }}
          />
        </label>
      )}
      <label style={{ display: 'block', marginTop: 12 }}>
        Trigger payload (JSON)
        <textarea
          value={payloadText}
          onChange={(event) => setPayloadText(event.target.value)}
          rows={9}
          style={{ display: 'block', width: '100%', maxWidth: 520, fontFamily: 'monospace' }}
        />
      </label>
      <button type="submit" disabled={workflow.status !== 'published'} style={{ marginTop: 12 }}>
        {mode === 'manual' ? 'Queue manual run' : 'Send webhook'}
      </button>
      {workflow.status !== 'published' && <p>Publish this workflow before triggering it.</p>}
      {status && <p role="status">{status}</p>}
    </form>
  );
}