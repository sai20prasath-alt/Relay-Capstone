const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
const TOKEN = import.meta.env.VITE_RELAY_API_TOKEN || 'dev-demo-token-change-me';

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${TOKEN}`,
    ...options.headers
  };
  const response = await fetch(url, { ...options, headers });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || `Request failed: ${response.status}`);
  }
  return payload;
}

export async function getWorkflows() {
  return request('/workflows');
}

export async function createWorkflow(workflow) {
  return request('/workflows', { method: 'POST', body: JSON.stringify(workflow) });
}

export async function publishWorkflow(id) {
  return request(`/workflows/${id}/publish`, { method: 'POST' });
}

export async function getWorkflow(id) {
  return request(`/workflows/${id}`);
}

export async function updateWorkflow(id, body) {
  return request(`/workflows/${id}`, { method: 'PUT', body: JSON.stringify(body) });
}

export async function deleteWorkflow(id) {
  const url = `${BASE_URL}/workflows/${id}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${TOKEN}`
    }
  });
  if (!response.ok && response.status !== 204) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error || `Request failed: ${response.status}`);
  }
}

export async function getRuns() {
  return request('/runs');
}

export async function getRun(id) {
  return request(`/runs/${id}`);
}

export async function createRun(body) {
  return request('/runs', { method: 'POST', body: JSON.stringify(body) });
}

export async function cancelRun(id) {
  return request(`/runs/${id}/cancel`, { method: 'POST' });
}

export async function triggerWebhook(id, payload, secret) {
  return request(`/hooks/${id}/trigger`, {
    method: 'POST',
    headers: { 'X-Relay-Secret': secret },
    body: JSON.stringify(payload)
  });
}

export async function getApprovals() {
  return request('/approvals');
}

export async function decideApproval(id, decision) {
  return request(`/approvals/${id}/decide`, { method: 'POST', body: JSON.stringify({ decision }) });
}
