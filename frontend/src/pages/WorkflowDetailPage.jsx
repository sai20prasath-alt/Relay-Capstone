import { useEffect, useState } from 'react';
import { deleteWorkflow, getWorkflow, updateWorkflow } from '../api/client';
import Toast from '../components/Toast';

export default function WorkflowDetailPage({ workflowId, onDeleted }) {
  const [workflow, setWorkflow] = useState(null);
  const [status, setStatus] = useState('Loading...');
  const [toast, setToast] = useState(null);
  const [name, setName] = useState('');
  const [workflowKey, setWorkflowKey] = useState('');
  const [limitsText, setLimitsText] = useState('{}');
  const [nodesText, setNodesText] = useState('[]');
  const [edgesText, setEdgesText] = useState('[]');

  useEffect(() => {
    if (!workflowId) return;

    async function loadWorkflow() {
      try {
        const data = await getWorkflow(workflowId);
        setWorkflow(data);
        setName(data.name || '');
        setWorkflowKey(data.workflowKey || '');
        setLimitsText(JSON.stringify(data.limits || {}, null, 2));
        setNodesText(JSON.stringify(data.nodes || [], null, 2));
        setEdgesText(JSON.stringify(data.edges || [], null, 2));
        setStatus('Loaded');
      } catch (error) {
        setStatus(error.message || 'Failed to load workflow');
      }
    }

    loadWorkflow();
  }, [workflowId]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!workflowId) {
    return <p>Please select a workflow.</p>;
  }

  if (!workflow) {
    return <p>{status}</p>;
  }

  async function handleSave(event) {
    event.preventDefault();

    let limits;
    let nodes;
    let edges;
    try {
      limits = JSON.parse(limitsText);
      nodes = JSON.parse(nodesText);
      edges = JSON.parse(edgesText);
    } catch {
      setStatus('nodes, edges, and limits must be valid JSON.');
      return;
    }

    try {
      const updated = await updateWorkflow(workflowId, {
        name,
        workflowKey,
        limits,
        nodes,
        edges
      });
      setWorkflow(updated);
      setStatus('Saved');
      setToast({ message: 'Workflow updated successfully', type: 'success' });
    } catch (error) {
      const message = error.message || 'Failed to update workflow';
      setStatus(message);
      setToast({ message, type: 'error' });
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm('Delete this workflow? This cannot be undone.');
    if (!confirmed) {
      return;
    }
    try {
      await deleteWorkflow(workflowId);
      setToast({ message: 'Workflow deleted', type: 'success' });
      onDeleted?.();
    } catch (error) {
      const message = error.message || 'Failed to delete workflow';
      setStatus(message);
      setToast({ message, type: 'error' });
    }
  }

  return (
    <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
      <h1>{workflow.name}</h1>
      <p><strong>Status:</strong> {workflow.status}</p>
      {status && <p>{status}</p>}
      {toast && <Toast message={toast.message} type={toast.type} />}
      <p><strong>Version:</strong> {workflow.version || 0}</p>
      <form onSubmit={handleSave}>
        <div style={{ marginBottom: 12 }}>
          <label>
            Name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={workflow.status === 'published'}
              style={{ marginLeft: 12, width: 360 }}
            />
          </label>
        </div>
        <div style={{ marginBottom: 12 }}>
          <label>
            Workflow key
            <input
              value={workflowKey}
              onChange={(event) => setWorkflowKey(event.target.value)}
              disabled={workflow.status === 'published'}
              style={{ marginLeft: 12, width: 360 }}
            />
          </label>
        </div>
        <div style={{ marginBottom: 12 }}>
          <label>Limits (JSON)</label>
          <textarea
            rows={4}
            value={limitsText}
            onChange={(event) => setLimitsText(event.target.value)}
            disabled={workflow.status === 'published'}
            style={{ display: 'block', width: '100%', maxWidth: 700, fontFamily: 'monospace' }}
          />
        </div>
        <div style={{ marginBottom: 12 }}>
          <label>Nodes (JSON)</label>
          <textarea
            rows={12}
            value={nodesText}
            onChange={(event) => setNodesText(event.target.value)}
            disabled={workflow.status === 'published'}
            style={{ display: 'block', width: '100%', maxWidth: 700, fontFamily: 'monospace' }}
          />
        </div>
        <div style={{ marginBottom: 12 }}>
          <label>Edges (JSON)</label>
          <textarea
            rows={6}
            value={edgesText}
            onChange={(event) => setEdgesText(event.target.value)}
            disabled={workflow.status === 'published'}
            style={{ display: 'block', width: '100%', maxWidth: 700, fontFamily: 'monospace' }}
          />
        </div>
        <button type="submit" disabled={workflow.status === 'published'}>
          Save changes
        </button>
        <button type="button" onClick={handleDelete} style={{ marginLeft: 8 }}>
          Delete workflow
        </button>
      </form>
    </div>
  );
}
