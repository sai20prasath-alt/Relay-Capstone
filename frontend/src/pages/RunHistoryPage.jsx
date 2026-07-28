import { useEffect, useState } from 'react';
import { cancelRun, getRuns } from '../api/client';
import StatusBadge from '../components/StatusBadge';

export default function RunHistoryPage({ onSelectRun }) {
  const [runs, setRuns] = useState([]);
  const [status, setStatus] = useState('Loading...');

  useEffect(() => {
    loadRuns();
  }, []);

  async function loadRuns() {
    try {
      const data = await getRuns();
      setRuns(data);
      setStatus('Loaded');
    } catch (error) {
      setStatus(error.message || 'Failed to load runs');
    }
  }

  async function handleCancel(id) {
    try {
      await cancelRun(id);
      await loadRuns();
    } catch (error) {
      setStatus(error.message || 'Failed to cancel run');
    }
  }

  return (
    <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
      <h1>Run History</h1>
      <p>{status}</p>
      <button onClick={loadRuns}>Refresh</button>
      <table border="1" cellPadding="8" style={{ borderCollapse: 'collapse', width: '100%', marginTop: 16 }}>
        <thead>
          <tr>
            <th>Run ID</th>
            <th>Workflow</th>
            <th>Status</th>
            <th>Created</th>
            <th>Actions</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => (
            <tr key={run._id}>
              <td>{run._id}</td>
              <td>{run.definitionSnapshot?.name || 'unknown'}</td>
              <td><StatusBadge status={run.status} /></td>
              <td>{new Date(run.createdAt).toLocaleString()}</td>
              <td>
                {['queued', 'running', 'waiting_approval'].includes(run.status) && (
                  <button onClick={() => handleCancel(run._id)}>Cancel</button>
                )}
              </td>
              <td>
                <button onClick={() => onSelectRun(run._id)}>View</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
