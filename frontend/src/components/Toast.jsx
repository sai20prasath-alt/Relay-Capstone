export default function Toast({ message, type = 'success' }) {
  return (
    <div
      style={{
        position: 'fixed',
        bottom: 24,
        right: 24,
        padding: '12px 16px',
        borderRadius: 8,
        backgroundColor: type === 'error' ? '#f56565' : '#2f855a',
        color: '#fff',
        boxShadow: '0 10px 30px rgba(0,0,0,0.15)',
        zIndex: 1000,
        minWidth: 260
      }}
    >
      {message}
    </div>
  );
}
