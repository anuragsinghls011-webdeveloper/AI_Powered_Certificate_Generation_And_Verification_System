require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const { connectDB, closeDB } = require('./config/db');
const { initializeAuthIndexes } = require('./services/authIndexes');
const { initializeJobIndexes } = require('./services/jobSubmission');
const { startCertificateWorker, stopCertificateWorker } = require('./queues/certificateWorker');
const { startEmailWorker, stopEmailWorker } = require('./queues/emailWorker');
const { startReportWorker, stopReportWorker, recoverStaleReports } = require('./queues/reportWorker');
const { closeQueues } = require('./queues');
const { startEventReportScheduler } = require('./services/eventReportScheduler');
const { startBulkScheduler } = require('./modules/bulkGeneration/jobQueue');
const { redisHealthCheck, closeRedis } = require('./config/redis');

async function startWorker() {
  try {
    const db = await connectDB();
    await initializeAuthIndexes(db);
    await initializeJobIndexes(db);
    console.log('[Worker] Connected to MongoDB successfully');

    // Only recover jobs with EXPIRED leases — never wipe active slots or healthy sibling workers.
    const now = new Date();
    const expiredReset = await db.collection('bulk_jobs').updateMany(
      { status: 'processing', lease_until: { $lt: now } },
      { $set: { status: 'queued', lease_owner: null, lease_until: new Date(0), next_attempt_at: now } }
    );
    if (expiredReset.modifiedCount > 0) {
      console.log(`[Worker] Recovered ${expiredReset.modifiedCount} expired-lease bulk job(s)`);
    }

    const redisAvailable = await redisHealthCheck();

    if (redisAvailable) {
      console.log('[Worker] Redis available — starting BullMQ workers');
      startCertificateWorker();
      startEmailWorker();
      startReportWorker();

      const recovered = await recoverStaleReports();
      if (recovered > 0) {
        console.log(`[Worker] Recovered ${recovered} stale event report(s)`);
      }
    } else {
      console.warn('[Worker] Redis NOT available — falling back to legacy setInterval schedulers');
      console.warn('[Worker] Set REDIS_URL in .env for durable queue processing');
      await startEventReportScheduler(db);
      startBulkScheduler(db);
    }

    console.log('[Worker] Dedicated Background Worker Process is running');

    let shuttingDown = false;
    const shutdown = async (signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`[Worker] Received ${signal}. Shutting down gracefully...`);
      try {
        await Promise.allSettled([
          stopCertificateWorker(),
          stopEmailWorker(),
          stopReportWorker()
        ]);
        await closeQueues().catch(() => {});
        await closeRedis().catch(() => {});
        await closeDB().catch(() => {});
      } catch (err) {
        console.error('[Worker] Error during shutdown:', err.message);
      }
      process.exit(0);
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('unhandledRejection', (reason) => {
      console.error('[Worker] Unhandled rejection:', reason);
    });
    process.on('uncaughtException', (err) => {
      console.error('[Worker] Uncaught exception:', err);
      shutdown('uncaughtException');
    });
  } catch (error) {
    console.error('[Worker] Fatal Error during startup:', error);
    process.exit(1);
  }
}

startWorker();
