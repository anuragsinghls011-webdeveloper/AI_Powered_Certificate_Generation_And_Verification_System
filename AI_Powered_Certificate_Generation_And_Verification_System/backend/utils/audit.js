// Audit log helper — stores BSON Date so MongoDB TTL indexes expire old logs automatically.
async function logAudit(db, entry) {
  try {
    await db.collection('audit_logs').insertOne({
      ...entry,
      timestamp: new Date()
    });
  } catch (e) { /* audit failures should never break the request */ }
}
module.exports = { logAudit };
