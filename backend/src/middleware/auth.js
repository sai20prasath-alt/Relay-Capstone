const { RELAY_API_TOKEN } = require('../config/env');

function requireAuth(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;

  if (!token || token !== RELAY_API_TOKEN) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  next();
}

module.exports = { requireAuth };