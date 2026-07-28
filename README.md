# Relay Capstone Implementation

This folder contains a starter implementation of the Relay workflow orchestrator using a React frontend and a Node.js/Express backend with MongoDB.

## Quick start

1. Install backend dependencies:
   - `cd backend && npm install`
2. Copy the example env file and adjust values if needed:
   - `cp .env.example .env`
3. Start MongoDB locally on `mongodb://localhost:27017`.
4. Start the backend:
   - `npm start`
5. Install frontend dependencies:
   - `cd ../frontend && npm install`
6. Start the frontend:
   - `npm run dev`

## Current status

- Backend scaffolded with health check, workflow listing, and run creation routes
- Frontend scaffolded with a simple console view
- MongoDB connection is wired through environment-based configuration

## Next steps

- Add authentication middleware and webhook routes
- Build the durable queue and worker engine
- Implement workflow validation and approval flow
- Add AI node execution and mock-world integration
