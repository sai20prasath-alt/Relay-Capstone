const Run = require('../models/Run');
const Step = require('../models/Step');
const Approval = require('../models/Approval');
const { executeNode } = require('./runner');
const { getNodeDefinition } = require('../loaders/nodeCatalog');
const { log } = require('../utils/logger');
const {
  WORKER_POLL_INTERVAL_MS,
  WORKER_LOCK_STALE_MS,
  DEFAULT_MAX_STEPS,
  STEP_RETRY_BASE_DELAY_MS,
  STEP_RETRY_MAX_ATTEMPTS
} = require('../config/env');
const mongoose = require('mongoose');

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(ms) || 0)));
}

function getRetryPolicy(node) {
  const maxAttempts = Number(node?.retry?.maxAttempts || STEP_RETRY_MAX_ATTEMPTS || 1);
  const baseDelayMs = Number(node?.retry?.baseDelayMs || STEP_RETRY_BASE_DELAY_MS || 0);
  return {
    maxAttempts: Math.max(1, maxAttempts),
    baseDelayMs: Math.max(0, baseDelayMs)
  };
}

function calculateBackoffMs(baseDelayMs, attemptNumber) {
  if (attemptNumber <= 1) {
    return 0;
  }
  return baseDelayMs * 2 ** (attemptNumber - 2);
}

async function claimRun(workerId) {
  const now = new Date();
  const staleBefore = new Date(now.getTime() - WORKER_LOCK_STALE_MS);

  const queuedRun = await Run.findOneAndUpdate(
    {
      status: 'queued',
      $or: [{ lockedAt: null }, { lockedAt: { $lt: staleBefore } }]
    },
    { status: 'running', lockedBy: workerId, lockedAt: now, startedAt: now },
    { sort: { createdAt: 1 }, new: true }
  );

  if (queuedRun) {
    return queuedRun;
  }

  const reclaimedRun = await Run.findOneAndUpdate(
    {
      status: 'running',
      $or: [{ lockedAt: null }, { lockedAt: { $lt: staleBefore } }]
    },
    { lockedBy: workerId, lockedAt: now },
    { sort: { updatedAt: 1 }, new: true }
  );

  if (reclaimedRun) {
    log('info', 'Reclaimed stale running run', { runId: reclaimedRun._id, workerId, previousLockedAt: reclaimedRun.lockedAt });
  }

  return reclaimedRun;
}

async function releaseRun(run) {
  run.lockedBy = null;
  run.lockedAt = null;
  await run.save();
}

function buildContext(run, stepOutputs) {
  return {
    trigger: { body: run.input },
    nodes: Object.fromEntries(
      Object.entries(stepOutputs).map(([nodeId, output]) => [nodeId, { output }])
    )
  };
}

function determineNextNode(currentNode, nodeOutput) {
  if (!currentNode.next) return null;
  if (typeof currentNode.next === 'string') return currentNode.next;
  if (typeof currentNode.next === 'object' && currentNode.next !== null) {
    if (Object.prototype.hasOwnProperty.call(nodeOutput, 'result')) {
      return currentNode.next[nodeOutput.result ? 'true' : 'false'];
    }
    return null;
  }
  return null;
}

async function hasApprovedGate(runId, nodeId) {
  const approved = await Approval.findOne({
    runId,
    status: 'approved',
    resumeNodeId: nodeId
  });
  return Boolean(approved);
}

async function runWorkerLoop() {
  const workerId = `worker-${new mongoose.Types.ObjectId()}`;
  log('info', `Worker started with id ${workerId}`);

  while (true) {
    try {
      const run = await claimRun(workerId);
      if (!run) {
        await new Promise((resolve) => setTimeout(resolve, WORKER_POLL_INTERVAL_MS));
        continue;
      }

      log('info', `Claimed run ${run._id}`);
      await processRun(run);
    } catch (error) {
      log('error', 'Worker loop error:', error);
      await new Promise((resolve) => setTimeout(resolve, WORKER_POLL_INTERVAL_MS));
    }
  }
}

async function processRun(run) {
  const definition = run.definitionSnapshot;
  const nodes = definition.nodes || [];
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const stepOutputs = {};

  const priorSteps = await Step.find({ runId: run._id }).sort({ createdAt: 1 }).lean();
  for (const step of priorSteps) {
    stepOutputs[step.nodeId] = step.output;
  }

  let currentNodeId = run.currentNodeId || (nodes[0] && nodes[0].id);
  let stepCount = run.currentStepCount || priorSteps.length || 0;

  while (currentNodeId) {
    // refresh run state to detect external cancellations
    const freshRun = await Run.findById(run._id);
    if (!freshRun) {
      // run disappeared; stop processing
      await releaseRun(run);
      return;
    }
    if (freshRun.status === 'cancelled') {
      // If run was cancelled while processing, mark finished and stop
      run.status = 'cancelled';
      run.finishedAt = new Date();
      await run.save();
      await releaseRun(run);
      return;
    }
    if (stepCount >= (definition.limits?.maxSteps || DEFAULT_MAX_STEPS)) {
      run.status = 'failed';
      run.failureReason = 'step_cap_exceeded';
      run.finishedAt = new Date();
      await run.save();
      return;
    }

    const node = nodeById.get(currentNodeId);
    if (!node) {
      run.status = 'failed';
      run.failureReason = `missing_node_${currentNodeId}`;
      run.finishedAt = new Date();
      await run.save();
      return;
    }

    const nodeDef = getNodeDefinition(node.type);
    if (!nodeDef) {
      run.status = 'failed';
      run.failureReason = `unsupported_node_type_${node.type}`;
      run.finishedAt = new Date();
      await run.save();
      return;
    }

    if (nodeDef.requires_approval && node.type !== 'approval') {
      const approvedGate = await hasApprovedGate(run._id, node.id);
      if (!approvedGate) {
        run.status = 'failed';
        run.failureReason = `approval_required_for_node_${node.id}`;
        run.finishedAt = new Date();
        await run.save();
        await releaseRun(run);
        return;
      }
    }

    const context = buildContext(run, stepOutputs);
    if (node.type === 'approval' && nodeDef.requires_approval) {
      const approvalStep = await Step.create({
        runId: run._id,
        nodeId: node.id,
        input: { nodeParams: node.params, context },
        attempts: 0,
        status: 'running'
      });
      run.status = 'waiting_approval';
      run.currentNodeId = node.id;
      await run.save();
      await releaseRun(run);
      const nextNodeId = typeof node.next === 'string' ? node.next : null;
      await Approval.create({ runId: run._id, stepId: approvalStep._id, status: 'pending', resumeNodeId: nextNodeId });
      return;
    }
    const step = await Step.create({
      runId: run._id,
      nodeId: node.id,
      input: { nodeParams: node.params, context },
      attempts: 0,
      status: 'running',
      timing: { startedAt: new Date(), retries: [] }
    });

    try {
      const retryPolicy = getRetryPolicy(node);
      let execResult = null;
      let lastError = null;

      for (let attempt = 1; attempt <= retryPolicy.maxAttempts; attempt += 1) {
        step.attempts = attempt;
        await step.save();

        // detect cancellation between attempts
        const midRun = await Run.findById(run._id);
        if (midRun && midRun.status === 'cancelled') {
          step.status = 'cancelled';
          step.output = { cancelled: true };
          step.timing = { ...step.timing, finishedAt: new Date() };
          await step.save();
          run.status = 'cancelled';
          run.finishedAt = new Date();
          await run.save();
          await releaseRun(run);
          return;
        }

        try {
          execResult = await executeNode(run, node, context);
          lastError = null;
          break;
        } catch (error) {
          lastError = error;
          const retryDelayMs = calculateBackoffMs(retryPolicy.baseDelayMs, attempt + 1);

          step.output = {
            error: error.message,
            retrying: attempt < retryPolicy.maxAttempts,
            nextRetryDelayMs: attempt < retryPolicy.maxAttempts ? retryDelayMs : 0
          };
          step.timing = {
            ...step.timing,
            retries: [
              ...(step.timing?.retries || []),
              {
                attempt,
                failedAt: new Date(),
                delayMs: attempt < retryPolicy.maxAttempts ? retryDelayMs : 0,
                error: error.message
              }
            ]
          };
          await step.save();

          if (attempt < retryPolicy.maxAttempts) {
            log('warn', `Retrying node ${node.id} for run ${run._id} after failure`, {
              attempt,
              maxAttempts: retryPolicy.maxAttempts,
              retryDelayMs,
              error: error.message
            });
            await sleep(retryDelayMs);
            continue;
          }
        }
      }

      if (!execResult) {
        throw lastError || new Error(`Node ${node.id} failed`);
      }

      step.output = execResult.output;
      step.status = 'succeeded';
      step.timing = {
        ...step.timing,
        finishedAt: new Date()
      };
      step.tokens = execResult.tokens || {};
      await step.save();

      stepOutputs[node.id] = execResult.output;
      stepCount += 1;
      run.currentStepCount = stepCount;
      run.currentNodeId = determineNextNode(node, execResult.output);
      currentNodeId = run.currentNodeId;
      run.status = node.type === 'approval' ? 'waiting_approval' : 'running';
      if (run.status === 'waiting_approval') {
        await run.save();
        await releaseRun(run);
        await Approval.create({ runId: run._id, stepId: step._id, status: 'pending' });
        return;
      }

      if (!run.currentNodeId) {
        run.status = 'succeeded';
        run.finishedAt = new Date();
        await run.save();
        await releaseRun(run);
        return;
      }

      await run.save();
    } catch (error) {
      step.status = 'failed';
      step.output = { error: error.message };
      step.timing = {
        ...step.timing,
        finishedAt: new Date()
      };
      await step.save();
      run.status = 'failed';
      run.failureReason = error.message;
      run.finishedAt = new Date();
      await run.save();
      await releaseRun(run);
      return;
    }
  }

  run.status = 'succeeded';
  run.finishedAt = new Date();
  await run.save();
  await releaseRun(run);
}

module.exports = { runWorkerLoop, claimRun, processRun, buildContext };