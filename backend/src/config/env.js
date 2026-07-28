const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const required = ['MONGO_URI', 'RELAY_API_TOKEN'];
const missing = required.filter((name) => !process.env[name]);

if (missing.length > 0) {
  throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
}

module.exports = {
  PORT: Number(process.env.PORT || 4000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  MONGO_URI: process.env.MONGO_URI,
  RELAY_API_TOKEN: process.env.RELAY_API_TOKEN,
  RELAY_WEBHOOK_SECRET_SALT: process.env.RELAY_WEBHOOK_SECRET_SALT || 'dev-salt',
  WORKER_POLL_INTERVAL_MS: Number(process.env.WORKER_POLL_INTERVAL_MS || 1000),
  WORKER_LOCK_STALE_MS: Number(process.env.WORKER_LOCK_STALE_MS || 30000),
  DEFAULT_MAX_STEPS: Number(process.env.DEFAULT_MAX_STEPS || 50),
  STEP_RETRY_BASE_DELAY_MS: Number(process.env.STEP_RETRY_BASE_DELAY_MS || 500),
  STEP_RETRY_MAX_ATTEMPTS: Number(process.env.STEP_RETRY_MAX_ATTEMPTS || 3),
  EXTERNAL_CALL_TIMEOUT_MS: Number(process.env.EXTERNAL_CALL_TIMEOUT_MS || 8000),
  MOCK_WORLD_BASE_URL: process.env.MOCK_WORLD_BASE_URL || 'http://localhost:5001',
  MOCK_PROVIDER_BASE_URL: process.env.MOCK_PROVIDER_BASE_URL || 'http://localhost:5002',
  AI_PROVIDER: process.env.AI_PROVIDER || 'mock',
  LOG_LEVEL: process.env.LOG_LEVEL || 'info'
};
