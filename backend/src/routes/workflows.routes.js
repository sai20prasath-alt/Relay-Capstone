const express = require('express');
const {
	listWorkflows,
	createWorkflow,
	publishWorkflow,
	compileWorkflow,
	getWorkflow,
	updateWorkflow,
	deleteWorkflow
} = require('../controllers/workflows.controller');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.get('/', requireAuth, listWorkflows);
router.post('/compile', requireAuth, compileWorkflow);
router.get('/:id', requireAuth, getWorkflow);
router.post('/', requireAuth, createWorkflow);
router.post('/:id/publish', requireAuth, publishWorkflow);
router.put('/:id', requireAuth, updateWorkflow);
router.delete('/:id', requireAuth, deleteWorkflow);

module.exports = router;