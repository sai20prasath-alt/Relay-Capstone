# Relay Quickstart

This guide gives you a practical path to run the Relay app end to end and understand the full workflow lifecycle from both the UI and the backend.

## 1. Prerequisites

Make sure you have:

- Node.js 18+ and npm
- MongoDB running locally at `mongodb://localhost:27017`
- Python 3 (optional, for the mock world and smoke tests)

## 2. Install dependencies

From the project root:

```bash
cd backend
npm install
cp .env.example .env
```

Then install the frontend dependencies:

```bash
cd ../frontend
npm install
```

## 3. Configure environment

The backend expects a local `.env` file. The default values in [backend/.env.example](../backend/.env.example) are suitable for local development:

```env
MONGO_URI=mongodb://localhost:27017/relay
RELAY_API_TOKEN=dev-demo-token-change-me
```

## 4. Start the backend

Open a terminal and run:

```bash
cd backend
npm start
```

The API should be available at:

- `http://localhost:4000/health`

## 5. Start the frontend

Open a second terminal and run:

```bash
cd frontend
npm run dev
```

The UI should open at:

- `http://localhost:5173`

## 6. Walk through the UI

Once both services are running, you can explore the application in the browser.

### Workflows view

- See the available workflows.
- Publish a workflow.
- Trigger a workflow manually or through a webhook.

### Run History view

- Watch runs appear after triggering workflows.
- Open a run detail to inspect its state and trace.

### Approvals view

- If a workflow pauses for approval, approve or reject it from the UI.

## 7. Optional: mock world and functional checks

For side-effect-heavy flows, start the mock world in another terminal:

```bash
python3 scripts/mock_world.py --port 9210
```

Then trigger workflows that depend on the mock world and inspect the resulting behavior.

## 8. Run tests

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

```bash
python3 scripts/smoke_test.py --url http://localhost:4000 --token dev-demo-token-change-me
```

## 9. What to expect

By the end of this walkthrough, you should be able to connect the following pieces:

1. Frontend actions trigger backend API requests.
2. Backend stores workflow definitions and run state.
3. Worker execution advances runs through nodes.
4. UI surfaces the resulting workflow, run, and approval state.
