const express = require('express');
const cors = require('cors');
const { connectDatabase } = require('./config/db');
const { PORT } = require('./config/env');
const workflowsRouter = require('./routes/workflows.routes');
const runsRouter = require('./routes/runs.routes');
const approvalsRouter = require('./routes/approvals.routes');
const hooksRouter = require('./routes/hooks.routes');
const { runWorkerLoop } = require('./engine/worker');
const { seedWorkflows } = require('./loaders/seedData');
const { loadNodeCatalog } = require('./loaders/nodeCatalog');
const { loadSamplePayloads } = require('./loaders/samplePayloads');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/workflows', workflowsRouter);
app.use('/runs', runsRouter);
app.use('/approvals', approvalsRouter);
app.use('/hooks', hooksRouter);

async function start() {
  await connectDatabase();
  // load node catalog and sample payloads at boot
  try {
    loadNodeCatalog();
    console.log('Node catalog loaded');
  } catch (err) {
    console.warn('Node catalog not loaded:', err.message);
  }

  try {
    const payloads = loadSamplePayloads();
    console.log(`Loaded ${payloads.length} sample payload(s)`);
  } catch (err) {
    console.warn('Sample payloads not loaded:', err.message);
  }

  await seedWorkflows();
  app.listen(PORT, () => {
    console.log(`Relay backend listening on port ${PORT}`);
  });

  runWorkerLoop().catch((error) => {
    console.error('Worker failed to start:', error);
    process.exit(1);
  });
}

start();
