/**
 * Centralized Express error-handling middleware.
 * Never leaks raw internal error messages on HTTP 500 responses.
 */
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const rawStatus = Number(err.statusCode || err.status);
  const statusCode = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
  console.error(`[Error ${statusCode}] ${req.method} ${req.originalUrl}:`, err.message || err);

  const safeMessage = statusCode >= 500
    ? (err.publicMessage || 'Internal server error')
    : (err.publicMessage || err.message || 'Request failed');

  res.status(statusCode).json({ error: safeMessage });
}

module.exports = errorHandler;
