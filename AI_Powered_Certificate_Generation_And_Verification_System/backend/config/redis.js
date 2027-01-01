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

let _lastHealth = { ok: false, at: 0 };
const HEALTH_CACHE_MS = 3000;

/**
 * Bounded fail-fast health check — reuses the shared connection when ready
 * instead of opening a fresh TLS handshake on every API request.
 */
async function redisHealthCheck(timeoutMs = 2500) {
  if (!REDIS_URL) return false;

  if (Date.now() - _lastHealth.at < HEALTH_CACHE_MS) {
    return _lastHealth.ok;
  }

  // Fast path: reuse existing ready shared connection
  if (_sharedConnection && _sharedConnection.status === 'ready') {
    let timer = null;
    try {
      const ok = await Promise.race([
        _sharedConnection.ping().then(res => res === 'PONG'),
        new Promise(resolve => {
          timer = setTimeout(() => resolve(false), timeoutMs);
          if (timer.unref) timer.unref();
        })
      ]);
      _lastHealth = { ok, at: Date.now() };
      return ok;
    } catch (_err) {
      _lastHealth = { ok: false, at: Date.now() };
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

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
    const ok = await Promise.race([pingTask, timeoutTask]);
    _lastHealth = { ok, at: Date.now() };
    return ok;
  } catch (_err) {
    _lastHealth = { ok: false, at: Date.now() };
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
