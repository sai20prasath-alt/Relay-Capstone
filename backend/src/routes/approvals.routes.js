const express = require('express');
const { listApprovals, decideApproval } = require('../controllers/approvals.controller');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.get('/', requireAuth, listApprovals);
router.post('/:id/decide', requireAuth, decideApproval);

module.exports = router;