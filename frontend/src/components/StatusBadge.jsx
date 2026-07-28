export default function StatusBadge({ status }) {
  const colors = {
    draft: '#999',
    published: '#2a7f62',
    queued: '#f59e0b',
    running: '#0ea5e9',
    waiting_approval: '#c084fc',
    succeeded: '#16a34a',
    failed: '#dc2626',
    cancelled: '#6b7280'
  };
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '4px 10px',
        borderRadius: 999,
        backgroundColor: colors[status] || '#6b7280',
        color: '#fff',
        fontSize: 12,
        textTransform: 'uppercase'
      }}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
