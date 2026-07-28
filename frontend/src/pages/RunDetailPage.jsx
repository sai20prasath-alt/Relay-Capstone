import { useEffect, useState } from 'react';
import { cancelRun, getRun } from '../api/client';
import StepTraceTable from '../components/StepTraceTable';
import StatusBadge from '../components/StatusBadge';

export default function RunDetailPage({ runId }) {
  const [run, setRun] = useState(null);
  const [status, setStatus] = useState('Loading...');

  useEffect(() => {
    if (!runId) return;
    loadRun();
    const timer = setInterval(loadRun, 2000);
    return () => clearInterval(timer);
  }, [runId]);

  async function loadRun() {
    try {
      const data = await getRun(runId);
      setRun(data);
      setStatus('Loaded');
    } catch (error) {
      setStatus(error.message || 'Failed to load run');
    }
  }

  async function handleCancel() {
    try {
      await cancelRun(runId);
      await loadRun();
    } catch (error) {
      setStatus(error.message || 'Failed to cancel run');
    }
  }

  if (!runId) {
    return <p>Please select a run from the history page.</p>;
  }

  if (!run) {
    return <p>{status}</p>;
  }

  return (
    <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
      <h1>Run Detail</h1>
      <p>{status}</p>
      <div style={{ marginBottom: 16 }}>
        <strong>Run:</strong> {run._id}
      </div>
      <div style={{ marginBottom: 16 }}>
        <strong>Workflow:</strong> {run.definitionSnapshot?.name || 'unknown'}
      </div>
      <div style={{ marginBottom: 16 }}>
        <strong>Status:</strong> <StatusBadge status={run.status} />
      </div>
      {['queued', 'running', 'waiting_approval'].includes(run.status) && (
        <button onClick={handleCancel} style={{ marginBottom: 16 }}>Cancel run</button>
      )}
      <div style={{ marginBottom: 16 }}>
        <strong>Resolved trigger input:</strong>
        <pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(run.input, null, 2)}</pre>
      </div>
      <div>
        <h2>Step Trace</h2>
        <StepTraceTable steps={run.steps || []} />
      </div>
    </div>
  );
}
