/**
 * Redis connection singleton for BullMQ queues and workers.
 *
 * BullMQ requires separate ioredis connections for Queue (client) and Worker
 * (subscriber). This module tracks every created connection for graceful shutdown
 * and implements a bounded, fail-fast health probe so outages never hang requests.
 */
const IORedis = require('ioredis');

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const isSecure = REDIS_URL.startsWith('rediss://');

const baseOptions = {
  maxRetriesPerRequest: null, // Required by BullMQ — it handles retries itself
  enableReadyCheck: true,
  connectTimeout: 5000,
  ...(isSecure ? { tls: { rejectUnauthorized: true } } : {}),
  retryStrategy(times) {
    return Math.min(times * 500, 15000);
  },
  reconnectOnError(err) {
    return err.message.includes('READONLY');
  }
};

const _connections = new Set();
let _sharedConnection = null;

function attachErrorHandler(conn, label = 'Redis') {
  conn.on('error', err => {
    console.error(`[${label}] Connection error:`, err.message);
  });
}

function createRedisConnection() {
  const conn = new IORedis(REDIS_URL, { ...baseOptions });
  attachErrorHandler(conn, 'RedisWorker');
  _connections.add(conn);
  conn.on('end', () => _connections.delete(conn));
  return conn;
}

function getSharedConnection() {
  if (!_sharedConnection) {
    _sharedConnection = new IORedis(REDIS_URL, { ...baseOptions });
    attachErrorHandler(_sharedConnection, 'Redis');
    _sharedConnection.on('connect', () => {
      console.log('[Redis] Connected to', REDIS_URL.replace(/\/\/.*@/, '//***@'));
    });
    _connections.add(_sharedConnection);
  }
  return _sharedConnection;
}

/**
 * Bounded fail-fast health check — never hangs when Redis is unreachable.
 */
async function redisHealthCheck(timeoutMs = 1500) {
  if (!REDIS_URL) return false;
  let probe = null;
  let timer = null;
  try {
    probe = new IORedis(REDIS_URL, {
      ...(isSecure ? { tls: { rejectUnauthorized: true } } : {}),
      connectTimeout: timeoutMs,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: () => null
    });
    probe.on('error', () => {});
    const pingTask = (async () => {
      await probe.connect();
      const result = await probe.ping();
      return result === 'PONG';
    })();
    const timeoutTask = new Promise(resolve => {
      timer = setTimeout(() => resolve(false), timeoutMs);
      if (timer.unref) timer.unref();
    });
    return await Promise.race([pingTask, timeoutTask]);
  } catch (_err) {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
    if (probe) {
      probe.disconnect();
    }
  }
}

async function closeRedis() {
  const all = Array.from(_connections);
  _connections.clear();
  _sharedConnection = null;
  await Promise.allSettled(all.map(conn => conn.quit().catch(() => conn.disconnect())));
}

module.exports = {
  createRedisConnection,
  getSharedConnection,
  redisHealthCheck,
  closeRedis,
  REDIS_URL
};
