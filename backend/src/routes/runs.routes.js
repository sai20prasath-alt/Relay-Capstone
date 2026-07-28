const express = require('express');
const { listRuns, getRun, createRun, cancelRun } = require('../controllers/runs.controller');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.get('/', requireAuth, listRuns);
router.get('/:id', requireAuth, getRun);
router.post('/', requireAuth, createRun);
router.post('/:id/cancel', requireAuth, cancelRun);

module.exports = router;