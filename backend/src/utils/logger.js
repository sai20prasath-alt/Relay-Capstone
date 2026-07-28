const { LOG_LEVEL } = require('../config/env');

const levels = ['debug', 'info', 'warn', 'error'];
const currentLevel = levels.indexOf(LOG_LEVEL || 'info');

function log(level, ...args) {
  if (levels.indexOf(level) >= currentLevel) {
    console[level](...args);
  }
}

module.exports = { log };