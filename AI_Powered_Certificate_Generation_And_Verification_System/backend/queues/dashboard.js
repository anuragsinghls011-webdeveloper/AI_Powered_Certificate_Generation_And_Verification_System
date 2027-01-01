/**
 * BullMQ Queue Dashboard API
 *
 * Strictly scoped per organization for tenant admins (`admin` / `super_admin`).
 * Platform operators listed in PLATFORM_ADMIN_EMAILS may inspect all tenants and drain queues.
 * Strips large/sensitive fields (such as base64 templateSnapshot and emails) from responses.
 */
const express = require('express');
const { getQueues } = require('./index');

const PLATFORM_ADMIN_EMAILS = new Set(
  String(process.env.PLATFORM_ADMIN_EMAILS || '')
    .split(',')
    .map(e => e.trim().toLowerCase())
    .filter(Boolean)
);

function isPlatformAdmin(req) {
  const email = String(req.user?.email || '').trim().toLowerCase();
  return Boolean(email && PLATFORM_ADMIN_EMAILS.has(email));
}

function belongsToOrg(job, req) {
  if (isPlatformAdmin(req)) return true;
  const orgId = req.organization?.id;
  return Boolean(orgId && job?.data?.organizationId === orgId);
}

function sanitizeJobData(data) {
  if (!data || typeof data !== 'object') return {};
  return {
    jobId: data.jobId || null,
    certId: data.certId || null,
    eventId: data.eventId || null,
    organizationId: data.organizationId || null,
    createdBy: data.createdBy || null
  };
}

function buildDashboardRouter() {
  const router = express.Router();

  router.get('/health', async (req, res) => {
    try {
      if (!isPlatformAdmin(req)) {
        return res.status(403).json({ error: 'Platform operator access required for global queue health.' });
      }
      const { certificateQueue, emailQueue, reportQueue } = getQueues();
      const [certCounts, emailCounts, reportCounts] = await Promise.all([
        certificateQueue.getJobCounts('active', 'waiting', 'completed', 'failed', 'delayed', 'paused'),
        emailQueue.getJobCounts('active', 'waiting', 'completed', 'failed', 'delayed', 'paused'),
        reportQueue.getJobCounts('active', 'waiting', 'completed', 'failed', 'delayed', 'paused')
      ]);
      res.json({
        status: 'ok',
        queues: {
          'certificate-generation': certCounts,
          'email-delivery': emailCounts,
          'event-report': reportCounts
        },
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('[QueueDashboard] health error:', error.message);
      res.status(500).json({ error: 'Failed to fetch queue health' });
    }
  });

  router.get('/:queueName/jobs', async (req, res) => {
    try {
      const queue = getQueueByName(req.params.queueName);
      if (!queue) return res.status(404).json({ error: 'Queue not found' });

      const allowedStatuses = new Set(['active', 'waiting', 'completed', 'failed', 'delayed', 'paused']);
      const status = allowedStatuses.has(req.query.status) ? req.query.status : 'failed';
      const page = Math.max(1, Number(req.query.page) || 1);
      const size = Math.min(100, Math.max(1, Number(req.query.size) || 20));
      const start = (page - 1) * size;
      const end = start + size - 1;

      const platform = isPlatformAdmin(req);
      const rawJobs = await queue.getJobs([status], platform ? start : 0, platform ? end : 499);
      const scopedJobs = platform ? rawJobs : rawJobs.filter(j => belongsToOrg(j, req));
      const pageJobs = platform ? scopedJobs : scopedJobs.slice(start, end + 1);
      const total = platform
        ? ((await queue.getJobCounts(status))[status] || 0)
        : scopedJobs.length;

      res.json({
        queue: req.params.queueName,
        status,
        total,
        page,
        size,
        jobs: pageJobs.map(j => ({
          id: j.id,
          name: j.name,
          data: sanitizeJobData(j.data),
          progress: j.progress,
          attemptsMade: j.attemptsMade,
          failedReason: j.failedReason ? String(j.failedReason).slice(0, 300) : null,
          createdAt: new Date(j.timestamp).toISOString(),
          processedOn: j.processedOn ? new Date(j.processedOn).toISOString() : null,
          finishedOn: j.finishedOn ? new Date(j.finishedOn).toISOString() : null
        }))
      });
    } catch (error) {
      console.error('[QueueDashboard] list error:', error.message);
      res.status(500).json({ error: 'Failed to list jobs' });
    }
  });

  router.post('/:queueName/jobs/:jobId/retry', async (req, res) => {
    try {
      const queue = getQueueByName(req.params.queueName);
      if (!queue) return res.status(404).json({ error: 'Queue not found' });

      const job = await queue.getJob(req.params.jobId);
      if (!job || !belongsToOrg(job, req)) return res.status(404).json({ error: 'Job not found' });

      await job.retry();
      res.json({ message: 'Job retried', jobId: job.id });
    } catch (error) {
      console.error('[QueueDashboard] retry error:', error.message);
      res.status(500).json({ error: 'Failed to retry job' });
    }
  });

  router.delete('/:queueName/jobs/:jobId', async (req, res) => {
    try {
      const queue = getQueueByName(req.params.queueName);
      if (!queue) return res.status(404).json({ error: 'Queue not found' });

      const job = await queue.getJob(req.params.jobId);
      if (!job || !belongsToOrg(job, req)) return res.status(404).json({ error: 'Job not found' });

      await job.remove();
      res.json({ message: 'Job removed', jobId: req.params.jobId });
    } catch (error) {
      console.error('[QueueDashboard] delete error:', error.message);
      res.status(500).json({ error: 'Failed to remove job' });
    }
  });

  router.post('/:queueName/drain', async (req, res) => {
    try {
      if (!isPlatformAdmin(req)) {
        return res.status(403).json({ error: 'Platform operator access required to drain queues.' });
      }
      const queue = getQueueByName(req.params.queueName);
      if (!queue) return res.status(404).json({ error: 'Queue not found' });

      await queue.drain();
      res.json({ message: `Queue ${req.params.queueName} drained` });
    } catch (error) {
      console.error('[QueueDashboard] drain error:', error.message);
      res.status(500).json({ error: 'Failed to drain queue' });
    }
  });

  return router;
}

const QUEUE_MAP = {
  'certificate-generation': 'certificateQueue',
  'email-delivery': 'emailQueue',
  'event-report': 'reportQueue'
};

function getQueueByName(name) {
  const key = QUEUE_MAP[name];
  if (!key) return null;
  const queues = getQueues();
  return queues[key];
}

module.exports = { buildDashboardRouter, isPlatformAdmin, belongsToOrg, sanitizeJobData };
