import { useEffect, useState } from 'react';
import { getApprovals, decideApproval } from '../api/client';

export default function ApprovalsPage() {
  const [approvals, setApprovals] = useState([]);
  const [status, setStatus] = useState('Loading...');

  useEffect(() => {
    loadApprovals();
  }, []);

  async function loadApprovals() {
    try {
      const data = await getApprovals();
      setApprovals(data);
      setStatus('Loaded');
    } catch (error) {
      setStatus(error.message || 'Failed to load approvals');
    }
  }

  async function handleDecision(id, decision) {
    try {
      await decideApproval(id, decision);
      await loadApprovals();
    } catch (error) {
      alert(error.message);
    }
  }

  return (
    <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
      <h1>Approval Queue</h1>
      <p>{status}</p>
      <button onClick={loadApprovals}>Refresh</button>
      {approvals.length === 0 ? (
        <p>No pending approvals.</p>
      ) : (
      <table border="1" cellPadding="8" style={{ borderCollapse: 'collapse', width: '100%', marginTop: 16 }}>
        <thead>
          <tr>
            <th>Approval ID</th>
            <th>Run</th>
            <th>Decision</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {approvals.map((approval) => (
            <tr key={approval._id}>
              <td>{approval._id}</td>
              <td>{approval.runId}</td>
              <td>{approval.status}</td>
              <td>
                <button onClick={() => handleDecision(approval._id, 'approved')} style={{ marginRight: 8 }}>
                  Approve
                </button>
                <button onClick={() => handleDecision(approval._id, 'rejected')}>
                  Reject
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      )}
    </div>
  );
}
