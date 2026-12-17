const { Queue, Worker } = require('bullmq');
const { getRedisClient } = require('../config/redis');

const handlers = new Map();
const pendingTimers = new Set();
const deadLetterJobs = [];
let bullQueue = null;
let bullWorker = null;

function registerJobHandler(name, fn) {
  handlers.set(name, fn);
}

function initQueueInfrastructure() {
  const redis = getRedisClient();
  if (!redis) {
    return { mode: 'IN_MEMORY_FALLBACK' };
  }

  try {
    bullQueue = new Queue('waynemart-quickcommerce-jobs', { connection: redis });
    bullWorker = new Worker(
      'waynemart-quickcommerce-jobs',
      async (job) => {
        const handler = handlers.get(job.name);
        if (handler) {
          return handler(job.data);
        }
        return null;
      },
      { connection: redis }
    );
    bullWorker.on('failed', (job, err) => {
      deadLetterJobs.push({
        jobName: job?.name,
        data: job?.data,
        error: err?.message,
        failedAt: new Date(),
      });
    });
    return { mode: 'BULLMQ_REDIS' };
  } catch (err) {
    console.warn('[Queue] Falling back to in-process scheduler:', err.message);
    return { mode: 'IN_MEMORY_FALLBACK' };
  }
}

async function scheduleDelayedJob(name, data, delayMs = 0) {
  if (bullQueue) {
    try {
      await bullQueue.add(name, data, {
        delay: Math.max(0, delayMs),
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
      });
      return;
    } catch (err) {
      console.warn('[Queue] BullMQ enqueue failed, running fallback timer:', err.message);
    }
  }

  const timer = setTimeout(async () => {
    pendingTimers.delete(timer);
    const handler = handlers.get(name);
    if (!handler) return;
    try {
      await handler(data);
    } catch (err) {
      deadLetterJobs.push({ jobName: name, data, error: err.message, failedAt: new Date() });
    }
  }, Math.max(0, delayMs));
  if (typeof timer.unref === 'function') timer.unref();
  pendingTimers.add(timer);
}

function getQueueStats() {
  return {
    mode: bullQueue ? 'BULLMQ_REDIS' : 'IN_MEMORY_FALLBACK',
    registeredHandlers: Array.from(handlers.keys()),
    pendingInMemoryTimers: pendingTimers.size,
    deadLetterCount: deadLetterJobs.length,
    deadLetterJobs: deadLetterJobs.slice(-20),
  };
}

async function shutdownQueue() {
  for (const t of pendingTimers) {
    clearTimeout(t);
  }
  pendingTimers.clear();
  if (bullWorker) await bullWorker.close().catch(() => {});
  if (bullQueue) await bullQueue.close().catch(() => {});
}

module.exports = {
  registerJobHandler,
  initQueueInfrastructure,
  scheduleDelayedJob,
  getQueueStats,
  shutdownQueue,
};
