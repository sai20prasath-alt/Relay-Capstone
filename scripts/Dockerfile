# Build context must be the project root (docker-compose sets context: .)
FROM python:3.12-slim

WORKDIR /app
COPY scripts/mock_world.py ./mock_world.py
COPY scripts/mock_provider.py ./mock_provider.py

# No third-party deps – both servers use stdlib only
EXPOSE 5001 5002
