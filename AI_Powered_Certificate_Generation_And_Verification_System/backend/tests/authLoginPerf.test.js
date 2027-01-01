const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

process.env.APP_URL ||= 'http://localhost:3000';
process.env.JWT_SECRET ||= 'login-perf-test-secret';
process.env.CERT_STORAGE_DIR ||= '/tmp/campuscert-test';
for (const name of [
  'API_JSON_BYTES', 'TEMPLATE_JSON_BYTES', 'BULK_MAX_FILE_SIZE', 'BULK_MAX_ROWS',
  'BULK_MAX_COLS', 'BULK_EXPANDED_BYTES', 'BULK_PAYLOAD_BYTES', 'TEMPLATE_MAX_FIELDS',
  'IMAGE_MAX_BYTES', 'IMAGE_MAX_PIXELS', 'WORKER_MEMORY_MB', 'WORK_TIMEOUT_MS',
  'WORK_CONCURRENCY', 'JOB_WORKERS', 'JOB_QUEUE_LIMIT', 'JOB_MAX_ATTEMPTS',
  'JOB_LEASE_MS', 'JOB_POLL_MS', 'WORK_RATE_WINDOW_SECONDS', 'WORK_RATE_LIMIT',
  'REPORT_MAX_ROWS'
]) process.env[name] ||= '100';

const { BCRYPT_ROUNDS, needsRehash, hashPassword, verifyPassword } = require('../utils/passwords');

test('hashPassword uses OWASP cost 10 and needsRehash flags legacy cost-12 hashes', async () => {
  assert.equal(BCRYPT_ROUNDS, 10);
  const modernHash = await hashPassword('Secret123');
  assert.equal(bcrypt.getRounds(modernHash), 10);
  assert.equal(needsRehash(modernHash), false);
  assert.equal(await verifyPassword('Secret123', modernHash), true);

  const legacyHash = await bcrypt.hash('Secret123', 12);
  assert.equal(needsRehash(legacyHash), true);
  assert.equal(await verifyPassword('Secret123', legacyHash), true);
});

test('POST /api/auth/login returns full memberships, skips deleteOne when no attempts exist, and rehashes legacy passwords in background', async () => {
  const legacyHash = await bcrypt.hash('StrongPass1', 12);
  const user = {
    id: 'user-1',
    name: 'Test User',
    email: 'fast@example.com',
    password_hash: legacyHash,
    status: 'active',
    current_org_id: 'org-1'
  };
  const org1 = { id: 'org-1', name: 'Primary Campus' };
  const org2 = { id: 'org-2', name: 'Secondary Campus' };
  const memberships = [
    { user_id: 'user-1', organization_id: 'org-1', role: 'admin', status: 'active' },
    { user_id: 'user-1', organization_id: 'org-2', role: 'editor', status: 'active' }
  ];
  let deleteAttemptCalled = false;
  let rehashUpdated = false;
  let rehashResolver;
  const rehashDone = new Promise((resolve) => { rehashResolver = resolve; });

  const dbModule = require('../config/db');
  dbModule.getDB = () => ({
    collection: (name) => {
      if (name === 'login_attempts') {
        return {
          findOne: async () => null,
          deleteOne: async () => { deleteAttemptCalled = true; },
          updateOne: async () => ({})
        };
      }
      if (name === 'users') {
        return {
          findOne: async () => user,
          updateOne: async (filter, update) => {
            if (update?.$set?.password_hash) {
              assert.equal(filter.password_hash, legacyHash);
              assert.equal(bcrypt.getRounds(update.$set.password_hash), 10);
              rehashUpdated = true;
              rehashResolver();
            }
            return { modifiedCount: 1 };
          }
        };
      }
      if (name === 'organization_memberships') {
        return {
          find: () => ({ toArray: async () => memberships })
        };
      }
      if (name === 'organizations') {
        return {
          findOne: async ({ id }) => (id === 'org-1' ? org1 : null),
          find: ({ id }) => ({
            toArray: async () => (id.$in.includes('org-2') ? [org2] : [])
          })
        };
      }
      if (name === 'sessions') {
        return { insertOne: async () => ({ insertedId: 's-1' }) };
      }
      if (name === 'audit_logs') {
        return { insertOne: async () => ({}) };
      }
      throw new Error(`Unexpected collection ${name}`);
    }
  });

  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../routes/authRoutes'));
  const server = await new Promise((resolve) => {
    const inst = app.listen(0, '127.0.0.1', () => resolve(inst));
  });
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/auth/login`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'fast@example.com', password: 'StrongPass1' })
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.user.password_hash, undefined);
    assert.equal(body.organization.id, 'org-1');
    assert.equal(body.membership.organization_id, 'org-1');
    assert.ok(Array.isArray(body.membership.permissions));
    assert.equal(body.memberships.length, 2);
    assert.equal(body.memberships[1].organization.name, 'Secondary Campus');
    assert.ok(body.access_token);
    assert.ok(body.refresh_token);
    assert.equal(deleteAttemptCalled, false, 'should skip deleteOne when no prior failed attempt record exists');

    await Promise.race([rehashDone, new Promise((_, rej) => setTimeout(() => rej(new Error('rehash timeout')), 2000))]);
    assert.equal(rehashUpdated, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
