import { useEffect, useState } from 'react';
import { deleteWorkflow, getWorkflows, publishWorkflow } from '../api/client';
import StatusBadge from '../components/StatusBadge';
import TriggerPanel from '../components/TriggerPanel';
import Toast from '../components/Toast';

export default function WorkflowListPage({ onSelectWorkflow }) {
  const [workflows, setWorkflows] = useState([]);
  const [status, setStatus] = useState('Loading...');
  const [selectedWorkflow, setSelectedWorkflow] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    loadWorkflows();
  }, []);

  async function loadWorkflows() {
    try {
      const data = await getWorkflows();
      setWorkflows(data);
      setStatus('Loaded');
    } catch (error) {
      setStatus(error.message || 'Failed to load workflows');
    }
  }

  async function handlePublish(id) {
    try {
      await publishWorkflow(id);
      await loadWorkflows();
      setToast({ message: 'Workflow published', type: 'success' });
    } catch (error) {
      setToast({ message: error.message || 'Failed to publish workflow', type: 'error' });
    }
  }

  async function handleDelete(id) {
    const confirmed = window.confirm('Delete this workflow? This cannot be undone.');
    if (!confirmed) {
      return;
    }

    try {
      await deleteWorkflow(id);
      if (selectedWorkflow && selectedWorkflow._id === id) {
        setSelectedWorkflow(null);
      }
      await loadWorkflows();
      setToast({ message: 'Workflow deleted', type: 'success' });
    } catch (error) {
      setToast({ message: error.message || 'Failed to delete workflow', type: 'error' });
    }
  }

  return (
    <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
      <h1>Relay Workflows</h1>
      <p>{status}</p>
      <button onClick={loadWorkflows}>Refresh</button>
      {toast && <Toast message={toast.message} type={toast.type} />}
      <table border="1" cellPadding="8" style={{ borderCollapse: 'collapse', width: '100%', marginTop: 16 }}>
        <thead>
          <tr>
            <th>Name</th>
            <th>Status</th>
            <th>Nodes</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {workflows.map((workflow) => (
            <tr key={workflow._id}>
              <td>{workflow.name}</td>
              <td><StatusBadge status={workflow.status} /></td>
              <td>{workflow.nodes?.length || 0}</td>
              <td>
                <button onClick={() => onSelectWorkflow?.(workflow._id)} style={{ marginRight: 8 }}>
                  View
                </button>
                <button onClick={() => setSelectedWorkflow(workflow)} style={{ marginRight: 8 }}>
                  Trigger
                </button>
                <button onClick={() => handlePublish(workflow._id)} disabled={workflow.status === 'published'}>
                  Publish
                </button>
                <button onClick={() => handleDelete(workflow._id)} style={{ marginLeft: 8 }}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {selectedWorkflow && (
        <TriggerPanel
          workflow={workflows.find((item) => item._id === selectedWorkflow._id) || selectedWorkflow}
        />
      )}
    </div>
  );
}
