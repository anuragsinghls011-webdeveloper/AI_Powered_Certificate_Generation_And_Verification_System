const test = require('node:test');
const assert = require('node:assert/strict');

process.env.APP_URL ||= 'http://localhost:3000';
process.env.JWT_SECRET ||= 'audit-regression-secret';
process.env.CERT_STORAGE_DIR ||= '/tmp/campuscert-test';
for (const name of [
  'API_JSON_BYTES', 'TEMPLATE_JSON_BYTES', 'BULK_MAX_FILE_SIZE', 'BULK_MAX_ROWS',
  'BULK_MAX_COLS', 'BULK_EXPANDED_BYTES', 'BULK_PAYLOAD_BYTES', 'TEMPLATE_MAX_FIELDS',
  'IMAGE_MAX_BYTES', 'IMAGE_MAX_PIXELS', 'WORKER_MEMORY_MB', 'WORK_TIMEOUT_MS',
  'WORK_CONCURRENCY', 'JOB_WORKERS', 'JOB_QUEUE_LIMIT', 'JOB_MAX_ATTEMPTS',
  'JOB_LEASE_MS', 'JOB_POLL_MS', 'WORK_RATE_WINDOW_SECONDS', 'WORK_RATE_LIMIT',
  'REPORT_MAX_ROWS'
]) process.env[name] ||= '100';

const { tenantDatabase } = require('../utils/tenant');
const errorHandler = require('../middleware/errorHandler');
const { belongsToOrg, sanitizeJobData } = require('../queues/dashboard');
const { validateRows } = require('../modules/bulkGeneration/validationEngine');
const { redisHealthCheck } = require('../config/redis');

test('tenantDatabase exposes organization-scoped updateMany', async () => {
  let capturedFilter = null;
  let capturedUpdate = null;
  const rawDb = {
    collection: () => ({
      updateMany: async (filter, update) => {
        capturedFilter = filter;
        capturedUpdate = update;
        return { modifiedCount: 2 };
      }
    })
  };
  const scopedDb = tenantDatabase(rawDb, {
    organization: { id: 'org-alpha' },
    user: { id: 'user-1' }
  });
  const res = await scopedDb.collection('bulk_records').updateMany(
    { job_id: 'job-1', status: 'failed' },
    { $set: { status: 'pending' } }
  );
  assert.equal(res.modifiedCount, 2);
  assert.deepEqual(capturedFilter, {
    $and: [
      { organization_id: 'org-alpha' },
      { job_id: 'job-1', status: 'failed' }
    ]
  });
  assert.deepEqual(capturedUpdate, { $set: { status: 'pending' } });
});

test('queue dashboard isolates tenants and strips base64 templateSnapshot', () => {
  const reqOrgA = { user: { email: 'admin@orga.com' }, organization: { id: 'org-a' } };
  assert.equal(belongsToOrg({ data: { organizationId: 'org-a' } }, reqOrgA), true);
  assert.equal(belongsToOrg({ data: { organizationId: 'org-b' } }, reqOrgA), false);

  const sanitized = sanitizeJobData({
    jobId: 'j-1',
    certId: 'CERT-2026-ABCDEF',
    organizationId: 'org-a',
    templateSnapshot: { background_image: 'data:image/png;base64,HUGE_BLOB' }
  });
  assert.equal(sanitized.templateSnapshot, undefined);
  assert.equal(sanitized.certId, 'CERT-2026-ABCDEF');
});

test('errorHandler masks raw internal 500 error messages', () => {
  let statusCode = 0;
  let payload = null;
  const res = {
    headersSent: false,
    status(code) { statusCode = code; return this; },
    json(body) { payload = body; return this; }
  };
  errorHandler(new Error('mongodb://secret-connection-leak'), { method: 'GET', originalUrl: '/api/x' }, res, () => {});
  assert.equal(statusCode, 500);
  assert.equal(payload.error, 'Internal server error');
});

test('redisHealthCheck fails fast when Redis is unavailable', async () => {
  const t0 = Date.now();
  const ok = await redisHealthCheck(300);
  const elapsed = Date.now() - t0;
  assert.equal(ok, false);
  assert.ok(elapsed < 2500, `expected fast failure, took ${elapsed}ms`);
});

test('validationEngine respects defaults.email during format validation', () => {
  const res = validateRows(
    [{ Name: 'Alice', Email: '' }],
    { Name: 'recipient_name', Email: 'email' },
    ['recipient_name'],
    { email: 'not-an-email' }
  );
  assert.equal(res.summary.invalid, 1);
  assert.equal(res.validated[0].errors[0].code, 'INVALID_EMAIL');
});
