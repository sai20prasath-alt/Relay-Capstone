import { useMemo, useState } from 'react';
import WorkflowListPage from './pages/WorkflowListPage';
import WorkflowDetailPage from './pages/WorkflowDetailPage';
import RunHistoryPage from './pages/RunHistoryPage';
import RunDetailPage from './pages/RunDetailPage';
import ApprovalsPage from './pages/ApprovalsPage';

const pages = {
  workflows: WorkflowListPage,
  runs: RunHistoryPage,
  approvals: ApprovalsPage
};

function App() {
  const [page, setPage] = useState('workflows');
  const [selectedRunId, setSelectedRunId] = useState(null);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState(null);
  const PageComponent = useMemo(() => pages[page], [page]);

  return (
    <div style={{ fontFamily: 'sans-serif' }}>
      <header style={{ padding: 24, borderBottom: '1px solid #ddd', display: 'flex', gap: 12, alignItems: 'center' }}>
        <h1 style={{ margin: 0 }}>Relay Console</h1>
        <nav>
          <button onClick={() => { setPage('workflows'); setSelectedRunId(null); }} style={{ marginRight: 8 }}>
            Workflows
          </button>
          <button onClick={() => { setPage('runs'); setSelectedRunId(null); }} style={{ marginRight: 8 }}>
            Run History
          </button>
          <button onClick={() => { setPage('approvals'); setSelectedRunId(null); }}>
            Approvals
          </button>
        </nav>
      </header>
      <main style={{ padding: 24 }}>
        {page === 'runs' && selectedRunId ? (
          <RunDetailPage runId={selectedRunId} />
        ) : page === 'workflows' && selectedWorkflowId ? (
          <WorkflowDetailPage
            workflowId={selectedWorkflowId}
            onDeleted={() => {
              setSelectedWorkflowId(null);
              setPage('workflows');
            }}
          />
        ) : (
          <PageComponent onSelectRun={setSelectedRunId} onSelectWorkflow={setSelectedWorkflowId} />
        )}
      </main>
    </div>
  );
}

export default App;
