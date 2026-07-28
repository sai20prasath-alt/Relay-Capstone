export default function StepTraceTable({ steps }) {
  return (
    <table border="1" cellPadding="8" style={{ borderCollapse: 'collapse', width: '100%' }}>
      <thead>
        <tr>
          <th>Node</th>
          <th>Status</th>
          <th>Attempts</th>
          <th>Timing</th>
          <th>AI tokens</th>
          <th>Resolved input</th>
          <th>Output</th>
        </tr>
      </thead>
      <tbody>
        {steps.map((step) => (
          <tr key={step._id}>
            <td>{step.nodeId}</td>
            <td>{step.status}</td>
            <td>{step.attempts}</td>
            <td>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{JSON.stringify(step.timing || {}, null, 2)}</pre>
            </td>
            <td>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{JSON.stringify(step.tokens || {}, null, 2)}</pre>
            </td>
            <td>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{JSON.stringify(step.input || {}, null, 2)}</pre>
            </td>
            <td>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{JSON.stringify(step.output, null, 2)}</pre>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
