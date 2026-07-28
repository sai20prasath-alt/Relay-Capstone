# Relay Capstone Implementation

This project combines a Node.js/Express backend with a React/Vite console so you can understand the full workflow lifecycle end to end: create or compile workflows, publish them, trigger runs, inspect traces, and handle approvals.

## 1. Prerequisites

Make sure the following are available:

- Node.js 18+ and npm
- MongoDB running locally at `mongodb://localhost:27017`
- Python 3 (optional, for the mock world and smoke tests)

## 2. One-time setup

From the project root:

```bash
cd backend
npm install
cp .env.example .env
```

Adjust the values in `.env` if needed. The defaults point to a local MongoDB instance and a demo token:

```env
MONGO_URI=mongodb://localhost:27017/relay
RELAY_API_TOKEN=dev-demo-token-change-me
```

Install frontend dependencies:

```bash
cd ../frontend
npm install
```

## 3. Start the full stack

Open two terminals.

### Terminal A - backend

```bash
cd backend
npm start
```

The backend should start on `http://localhost:4000`.

### Terminal B - frontend

```bash
cd frontend
npm run dev
```

The UI should open at `http://localhost:5173`.

## 4. End-to-end UI walkthrough

Once both services are up, you can follow the full flow in the console.

### A. Browse workflows

Open the Relay Console in the browser and go to the Workflows view. You should see seeded workflows and their published/draft status.

### B. Publish a workflow

- Choose a workflow from the list.
- Click Publish.
- If the definition is invalid, the backend will reject it and show validation errors.

### C. Trigger a workflow

From the workflow list:

- Select a workflow.
- Click Trigger.
- Choose Manual API trigger or Webhook trigger.
- Submit a JSON payload.

The backend queues the run and the frontend shows the new run in the Run History view.

### D. Inspect run execution

Open Run History and click View on a run.

You should be able to confirm:

- run status changes over time
- step traces are recorded
- failures or approvals appear in the run detail view

### E. Handle approvals

If a workflow pauses at an approval node:

- open the Approvals page
- approve or reject the pending decision
- confirm the run resumes or cancels appropriately

## 5. Optional: mock world and functional checks

For the more complete functional flow, start the mock world in another terminal:

```bash
python3 scripts/mock_world.py --port 9210
```

Then trigger flows that rely on mock-side effects and inspect the ledger behavior.

## 6. Testing

### Backend tests

```bash
cd backend
node --test tests/integration.test.js
```

### NL compiler eval

```bash
cd backend
npm run eval:nl
```

### Smoke test (optional)

If the mock world is running and the backend is up, you can run:

```bash
python3 scripts/smoke_test.py --url http://localhost:4000 --token dev-demo-token-change-me
```

## 7. Expected mental model

The app is organized around this flow:

1. Frontend calls the backend API.
2. Backend stores workflow definitions and run state.
3. Worker execution advances runs through nodes.
4. UI surfaces the resulting workflow, run, and approval state.

That combination gives you a complete picture of both the API contract and the user experience.

