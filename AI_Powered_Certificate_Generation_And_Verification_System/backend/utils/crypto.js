const crypto = require('crypto');

const PREFIX = 'enc:v1:';
const IV_BYTES = 12;
let warnedFallback = false;

function deriveKey(purpose) {
  const rawKey = (process.env.DATA_ENCRYPTION_KEY || '').trim();
  if (rawKey) {
    if (/^[0-9a-fA-F]{64}$/.test(rawKey) && purpose === 'cipher') {
      return Buffer.from(rawKey, 'hex');
    }
    return crypto.createHash('sha256').update(`campuscert:${purpose}:v1:${rawKey}`).digest();
  }

  const secret = (process.env.JWT_SECRET || '').trim();
  if (!secret) {
    throw new Error('DATA_ENCRYPTION_KEY or JWT_SECRET is required for encryption');
  }
  if (!warnedFallback && process.env.NODE_ENV === 'production') {
    warnedFallback = true;
    console.warn('[CRYPTO] DATA_ENCRYPTION_KEY not set — deriving AES-256-GCM key from JWT_SECRET. Set a dedicated 64-hex DATA_ENCRYPTION_KEY in production.');
  }
  return crypto.createHash('sha256').update(`campuscert:${purpose}:v1:${secret}`).digest();
}

function isEncrypted(value) {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

/**
 * Encrypts a string using AES-256-GCM with a random 96-bit IV per value.
 * Returns null/empty/already-encrypted values unchanged.
 */
function encryptField(value) {
  if (value === null || value === undefined || value === '') return value;
  const text = String(value);
  if (isEncrypted(text)) return text;

  const key = deriveKey('cipher');
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts a value encrypted by encryptField().
 * Backward-compatible: returns plaintext/legacy values unchanged.
 */
function decryptField(value) {
  if (!isEncrypted(value)) return value;
  const payload = value.slice(PREFIX.length);
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted field payload');
  }

  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveKey('cipher');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
}

/**
 * Deterministic HMAC-SHA256 blind index for exact-match searches on encrypted fields.
 */
function blindIndex(value) {
  if (value === null || value === undefined) return null;
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return null;
  const key = deriveKey('blind-index');
  return crypto.createHmac('sha256', key).update(normalized).digest('hex');
}

/**
 * Returns a shallow copy of a certificate document with PII fields decrypted
 * and internal blind-index hash removed.
 */
function decryptCertificatePii(cert) {
  if (!cert || typeof cert !== 'object') return cert;
  const copy = { ...cert };
  delete copy.recipient_email_hash;
  if (copy.recipient_email) {
    try {
      copy.recipient_email = decryptField(copy.recipient_email);
    } catch (err) {
      console.error('[CRYPTO] Failed to decrypt recipient_email for cert', copy.cert_id, err.message);
    }
  }
  return copy;
}

module.exports = {
  isEncrypted,
  encryptField,
  decryptField,
  blindIndex,
  decryptCertificatePii
};
