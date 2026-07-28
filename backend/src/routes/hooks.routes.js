const express = require('express');
const { triggerWorkflow } = require('../controllers/hooks.controller');

const router = express.Router();
router.post('/:id/trigger', triggerWorkflow);

module.exports = router;