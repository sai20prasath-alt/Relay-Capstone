# Relay — Workflow Orchestration Capstone

A full-stack workflow orchestration system with:

- **Backend** — Node.js / Express API + background worker (port `4000`)
- **Frontend** — React / Vite SPA served by nginx (port `3000`)
- **MongoDB** — persistent workflow and run state (port `27017`)
- **Mock World** — Python stub for external side-effects (port `5001`)
- **Mock Provider** — Python stub for AI completions (port `5002`)

---

## Table of Contents

1. [Architecture overview](#1-architecture-overview)
2. [Prerequisites](#2-prerequisites)
3. [Quick start with Docker Compose](#3-quick-start-with-docker-compose)
4. [Environment variables](#4-environment-variables)
5. [Individual Docker builds](#5-individual-docker-builds)
6. [Local development (without Docker)](#6-local-development-without-docker)
7. [Running tests](#7-running-tests)
8. [UI walkthrough](#8-ui-walkthrough)
9. [Useful Docker commands](#9-useful-docker-commands)
10. [Project structure](#10-project-structure)

---

## 1. Architecture overview

```
Browser
  │
  ▼ :3000
┌─────────────┐
│  nginx      │  serves the compiled React SPA
│ (frontend)  │
└─────────────┘
       │ fetch API calls to port 4000
       ▼ :4000
┌─────────────────────────────────────────────┐
│  Express API  +  Background Worker          │
│  (backend)                                  │
│                                             │
│  • REST routes: /workflows /runs            │
│    /approvals /hooks                        │
│  • Worker polls DB and advances run state   │
│  • Calls mock-world & mock-provider         │
└───────┬──────────┬──────────────────────────┘
        │          │
        ▼ :27017   ▼ :5001 / :5002
   ┌────────┐  ┌───────────────────────┐
   │ MongoDB│  │ mock-world            │
   │        │  │ mock-provider (AI)    │
   └────────┘  └───────────────────────┘
```

All services share a Docker Compose network so container hostnames resolve automatically.

---

## 2. Prerequisites

| Tool | Minimum version |
|------|----------------|
| [Docker Engine](https://docs.docker.com/engine/install/) | 24+ |
| [Docker Compose](https://docs.docker.com/compose/install/) | v2.20+ (bundled with Docker Desktop) |

> No Node.js, Python, or MongoDB installation is required on the host when using Docker.

---

## 3. Quick start with Docker Compose

### 3a. Clone and configure

```bash
git clone <repo-url>
cd Relay-Capstone

# Create your .env from the template
cp .env.example .env
```

Open `.env` and set at minimum:

```env
RELAY_API_TOKEN=your-secret-token
```

`MONGO_URI` is automatically overridden by Docker Compose to point to the `mongo` container, so you do not need to change it.

### 3b. Build and start all services

```bash
docker compose up --build
```

Docker Compose will:
1. Pull `mongo:7` and `python:3.12-slim` base images.
2. Build the **backend**, **frontend**, **mock-world**, and **mock-provider** images.
3. Start MongoDB and wait for it to become healthy.
4. Start the mock services.
5. Start the backend (waits for MongoDB to be healthy).
6. Start the frontend nginx container (waits for the backend health check to pass).

First build takes roughly **2–3 minutes**. Subsequent starts (without `--build`) are near-instant.

### 3c. Open the app

| Service | URL |
|---------|-----|
| Frontend (React UI) | http://localhost:3000 |
| Backend API | http://localhost:4000 |
| Health check | http://localhost:4000/health |
| Mock World | http://localhost:5001 |
| Mock Provider | http://localhost:5002 |

### 3d. Stop all services

```bash
# Stop containers but keep volumes (MongoDB data preserved)
docker compose down

# Stop AND delete MongoDB data volume
docker compose down -v
```

---

## 4. Environment variables

All variables are documented in [.env.example](.env.example). Copy it to `.env` before starting.

| Variable | Default | Description |
|----------|---------|-------------|
| `MONGO_URI` | `mongodb://localhost:27017/relay` | MongoDB connection string. Overridden by Compose to `mongodb://mongo:27017/relay` |
| `RELAY_API_TOKEN` | — **required** | Bearer token for API authentication |
| `PORT` | `4000` | Backend HTTP port |
| `NODE_ENV` | `development` | Set to `production` in Compose |
| `RELAY_WEBHOOK_SECRET_SALT` | `dev-salt` | HMAC salt for webhook secrets |
| `WORKER_POLL_INTERVAL_MS` | `1000` | How often the worker checks for pending runs |
| `WORKER_LOCK_STALE_MS` | `30000` | How long before a worker lock expires |
| `DEFAULT_MAX_STEPS` | `50` | Maximum steps per run |
| `STEP_RETRY_BASE_DELAY_MS` | `500` | Base backoff delay for step retries |
| `STEP_RETRY_MAX_ATTEMPTS` | `3` | Maximum step retry count |
| `EXTERNAL_CALL_TIMEOUT_MS` | `8000` | Timeout for HTTP calls to external services |
| `MOCK_WORLD_BASE_URL` | `http://localhost:5001` | Overridden to `http://mock-world:5001` in Compose |
| `MOCK_PROVIDER_BASE_URL` | `http://localhost:5002` | Overridden to `http://mock-provider:5002` in Compose |
| `AI_PROVIDER` | `mock` | `mock` \| `openai` \| `anthropic` |
| `LOG_LEVEL` | `info` | `error` \| `warn` \| `info` \| `debug` |

---

## 5. Individual Docker builds

You can build and run each service independently. All builds use **the project root as the build context**.

### Backend

```bash
# From the project root
docker build -f backend/Dockerfile -t relay-backend .

docker run --rm -p 4000:4000 \
  -e MONGO_URI="mongodb://host.docker.internal:27017/relay" \
  -e RELAY_API_TOKEN="your-token" \
  relay-backend
```

### Frontend

```bash
docker build -f frontend/Dockerfile \
  --build-arg VITE_API_BASE_URL=http://localhost:4000 \
  -t relay-frontend .

docker run --rm -p 3000:80 relay-frontend
```

### Mock World

```bash
docker build -f scripts/Dockerfile -t relay-mocks .

docker run --rm -p 5001:5001 relay-mocks \
  python mock_world.py --port 5001
```

### Mock Provider

```bash
docker build -f scripts/Dockerfile -t relay-mocks .

docker run --rm -p 5002:5002 -e PORT=5002 relay-mocks \
  python mock_provider.py
```

---

## 6. Local development (without Docker)

### Prerequisites

- Node.js 18+
- npm
- MongoDB running locally (`mongodb://localhost:27017`)
- Python 3.10+ (optional, for mock services)

### Setup

```bash
# Backend
cd backend
npm install
cp ../.env.example ../.env   # edit as needed
npm start                    # http://localhost:4000

# Frontend (new terminal)
cd frontend
npm install
npm run dev                  # http://localhost:5173

# Mock World (new terminal, optional)
python scripts/mock_world.py --port 5001

# Mock Provider (new terminal, optional)
python scripts/mock_provider.py   # listens on :5002
```

---

## 7. Running tests

### Backend unit / integration tests

```bash
# From inside the running backend container
docker compose exec backend node --test tests/integration.test.js

# Or locally
cd backend && node --test tests/*.test.js
```

### NL compiler evaluation

```bash
docker compose exec backend npm run eval:nl
```

### Smoke test

The smoke test exercises the full HTTP API. Run it while all containers are up:

```bash
python scripts/smoke_test.py --url http://localhost:4000 --token <RELAY_API_TOKEN>
```

### Duplication / idempotency check

```bash
python scripts/duplication_check.py
```

---

## 8. UI walkthrough

Once the stack is running at http://localhost:3000:

1. **Workflows list** — Browse seeded workflows. Published workflows show a green badge.
2. **Publish** — Select a workflow → click Publish. The backend validates the definition and rejects invalid ones with errors.
3. **Trigger** — Select a published workflow → click Trigger → choose Manual API or Webhook, submit a JSON payload. The run appears in Run History.
4. **Run detail** — Click View on any run to see per-step traces, timing, and status changes in real time.
5. **Approvals** — If a workflow pauses at an approval node, open the Approvals page, approve or reject, and confirm the run resumes or cancels.

---

## 9. Useful Docker commands

```bash
# View live logs for all services
docker compose logs -f

# View logs for a single service
docker compose logs -f backend

# Rebuild only the backend image (e.g. after a code change)
docker compose up --build backend

# Open a shell inside the backend container
docker compose exec backend sh

# List running containers and health status
docker compose ps

# Remove all containers, networks, and images built for this project
docker compose down --rmi local

# Remove everything including volumes (deletes MongoDB data)
docker compose down -v --rmi local
```

---

## 10. Project structure

```
Relay-Capstone/
├── .env.example             # Environment variable template
├── .dockerignore            # Files excluded from all Docker build contexts
├── docker-compose.yml       # Full-stack orchestration
├── README.md
│
├── backend/
│   ├── Dockerfile           # Node.js multi-stage build (build context: project root)
│   ├── package.json
│   └── src/
│       ├── server.js        # Express app entry-point
│       ├── adapters/        # AI provider adapters (mock / real)
│       ├── config/          # env.js, db.js (Mongoose + in-memory fallback)
│       ├── controllers/     # Route handlers
│       ├── engine/          # Workflow runner, worker, NL compiler, validator
│       ├── loaders/         # Node catalog, seed data, sample payloads
│       ├── middleware/       # Auth, webhook secret
│       ├── models/          # Mongoose schemas
│       ├── routes/          # Express routers
│       └── utils/           # Logger, idempotency keys
│
├── frontend/
│   ├── Dockerfile           # Vite build → nginx serve (build context: project root)
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── api/client.js    # Fetch wrapper (reads VITE_API_BASE_URL)
│       ├── components/      # StatusBadge, StepTraceTable, Toast, TriggerPanel
│       └── pages/           # WorkflowList, WorkflowDetail, RunHistory, RunDetail, Approvals
│
├── scripts/
│   ├── Dockerfile           # Python image for both mock services
│   ├── mock_world.py        # External side-effects stub  (:5001)
│   ├── mock_provider.py     # AI completions stub         (:5002)
│   ├── smoke_test.py        # End-to-end API smoke test
│   └── duplication_check.py # Idempotency verification
│
└── data/
    ├── node_catalog.json    # Available workflow node types
    ├── seed_workflows.json  # Workflows loaded at startup
    ├── sample_payloads.jsonl
    └── nl_eval.jsonl        # NL compiler evaluation dataset
```

