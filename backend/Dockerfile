# Build context must be the project root (docker-compose sets context: .)
# ---- deps stage ----
FROM node:20-alpine AS deps
WORKDIR /app
COPY backend/package.json ./
RUN npm install --omit=dev

# ---- runtime stage ----
FROM node:20-alpine AS runtime
WORKDIR /app

# Non-root user for security
RUN addgroup -S relay && adduser -S relay -G relay

COPY --from=deps /app/node_modules ./node_modules
COPY backend/src ./src
# data/ lives at project root and is required by loaders
COPY data ./data

USER relay
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:4000/health || exit 1

CMD ["node", "src/server.js"]
