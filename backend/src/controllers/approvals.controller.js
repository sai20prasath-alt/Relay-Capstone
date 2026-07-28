const Run = require('../models/Run');
const Approval = require('../models/Approval');
const Step = require('../models/Step');

async function listApprovals(req, res) {
  const approvals = await Approval.find({ status: 'pending' }).sort({ createdAt: 1 }).lean();
  res.json(approvals);
}

async function decideApproval(req, res) {
  const approval = await Approval.findById(req.params.id);
  if (!approval) {
    return res.status(404).json({ error: 'Approval not found' });
  }
  if (approval.status !== 'pending') {
    return res.status(400).json({ error: 'approval_already_resolved' });
  }

  const decision = req.body.decision;
  if (!['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({ error: 'invalid_decision' });
  }

  approval.status = decision;
  approval.decidedBy = req.headers['x-user'] || 'unknown';
  approval.decidedAt = new Date();
  await approval.save();

  const run = await Run.findById(approval.runId);
  if (!run) {
    return res.status(500).json({ error: 'run_missing' });
  }

  if (decision === 'rejected') {
    run.status = 'failed';
    run.failureReason = 'approval_rejected';
    run.finishedAt = new Date();
    await run.save();
    return res.json({ approval, run });
  }

  run.status = 'queued';
  run.lockedBy = null;
  run.lockedAt = null;
  run.currentNodeId = approval.resumeNodeId || run.currentNodeId;
  await run.save();

  res.json({ approval, run });
}

module.exports = { listApprovals, decideApproval };