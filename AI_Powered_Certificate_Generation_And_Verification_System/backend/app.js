const express = require('express');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const config = require('./config/security');
const browser = require('./middleware/browserSecurity');

// Route imports
const authRoutes = require('./routes/authRoutes');
const eventRoutes = require('./routes/eventRoutes');
const templateRoutes = require('./routes/templateRoutes');
const aiRoutes = require('./routes/aiRoutes');
const certificateRoutes = require('./routes/certificateRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const verifyRoutes = require('./routes/verifyRoutes');
const bulkModule = require('./modules/bulkGeneration/routes');
const { buildDashboardRouter } = require('./queues/dashboard');
const { redisHealthCheck } = require('./config/redis');

// Middleware imports
const errorHandler = require('./middleware/errorHandler');

const app = express();
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS);
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 1) {
  throw new Error('TRUST_PROXY_HOPS must be a positive integer');
}
app.set('trust proxy', trustProxyHops);

// --- Global Middleware ---
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
  next();
});
app.use(compression());
app.use(browser.originGuard, browser.corsPolicy);
// Design Studio templates embed background/signature/logo images as data URLs.
const smallJson = express.json({ limit: config.jsonBytes });
const templateJson = express.json({ limit: config.templateBytes });
const aiJson = express.json({ limit: '32kb' });
app.use((req, res, next) => {
  // If multipart form data (e.g. file upload), multer parses it
  if (req.is('multipart/form-data')) return next();
  return (req.path.startsWith('/api/templates') || req.path === '/api/ai/design-from-sketch' ? templateJson
    : req.path.startsWith('/api/ai') ? aiJson : smallJson)(req, res, next);
});
app.use(cookieParser());
// CSRF is no longer needed since we use localStorage (Bearer tokens) exclusively
// app.get('/api/auth/csrf', browser.csrfToken);
// app.use('/api', browser.csrfGuard);

// --- API Routes ---
// Liveness probe (never hangs on external dependencies)
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime()
  });
});

// Readiness probe (checks MongoDB + bounded Redis ping)
app.get('/api/ready', async (_req, res) => {
  let mongoOk = false;
  try {
    const { getDB } = require('./config/db');
    await Promise.race([
      getDB().command({ ping: 1 }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('mongo ping timeout')), 1500))
    ]);
    mongoOk = true;
  } catch (_err) {
    mongoOk = false;
  }
  const redisOk = await redisHealthCheck(1500);
  const ready = mongoOk;
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'degraded',
    mongo: mongoOk ? 'connected' : 'disconnected',
    redis: redisOk ? 'connected' : 'disconnected',
    queueSystem: redisOk ? 'bullmq' : 'legacy',
    uptime: process.uptime()
  });
});

const authMw = require('./middleware/authMiddleware');

app.use('/api/auth', authRoutes);
app.use('/api/verify', verifyRoutes);

const privateBoundary = [authMw.authenticateUser(), authMw.resolveOrganization()];
app.use('/api/events', ...privateBoundary, eventRoutes);
app.use('/api/templates', ...privateBoundary, templateRoutes);
app.use('/api/ai', ...privateBoundary, aiRoutes);
app.use('/api/certificates', ...privateBoundary, certificateRoutes);
app.use('/api/analytics', ...privateBoundary, authMw.requirePermission('analytics.read'), analyticsRoutes);
app.use('/api/reports', ...privateBoundary, require('./routes/reportRoutes'));
app.use('/api/admin/queues', ...privateBoundary, authMw.requireRole('admin', 'super_admin'), buildDashboardRouter());

// --- Error Handler (must be last) ---

/**
 * Mounts the bulk generation module routes.
 * Called after DB connection is established since bulk routes need the db instance.
 */
function mountBulkRoutes(db) {
  const authMw = require('./middleware/authMiddleware');
  app.use('/api/bulk', ...privateBoundary, bulkModule.build(db));
  app.use(errorHandler);
}

module.exports = { app, mountBulkRoutes };
