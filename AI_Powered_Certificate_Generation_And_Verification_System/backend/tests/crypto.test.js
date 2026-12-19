const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const {
  isEncrypted,
  encryptField,
  decryptField,
  blindIndex,
  decryptCertificatePii
} = require('../utils/crypto');

test('AES-256-GCM encrypts with random IVs and decrypts back accurately', () => {
  const prevKey = process.env.DATA_ENCRYPTION_KEY;
  process.env.DATA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  try {
    const email = 'student@university.edu';
    const enc1 = encryptField(email);
    const enc2 = encryptField(email);

    assert.equal(isEncrypted(enc1), true);
    assert.equal(isEncrypted(enc2), true);
    assert.notEqual(enc1, enc2, 'Each encryption must use a fresh random IV');
    assert.equal(enc1.includes(email), false, 'Ciphertext must not expose plaintext');
    assert.equal(decryptField(enc1), email);
    assert.equal(decryptField(enc2), email);
    assert.equal(encryptField(enc1), enc1, 'Double-encryption must be a no-op');
  } finally {
    if (prevKey === undefined) delete process.env.DATA_ENCRYPTION_KEY;
    else process.env.DATA_ENCRYPTION_KEY = prevKey;
  }
});

test('decryptField preserves legacy plaintext values and detects tampering', () => {
  const prevKey = process.env.DATA_ENCRYPTION_KEY;
  process.env.DATA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  try {
    assert.equal(decryptField('legacy@example.com'), 'legacy@example.com');
    assert.equal(decryptField(''), '');
    assert.equal(decryptField(null), null);

    const enc = encryptField('secret@example.com');
    const parts = enc.split(':');
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${parts[3]}:${Buffer.from('corrupted').toString('base64')}`;
    assert.throws(() => decryptField(tampered));
  } finally {
    if (prevKey === undefined) delete process.env.DATA_ENCRYPTION_KEY;
    else process.env.DATA_ENCRYPTION_KEY = prevKey;
  }
});

test('blindIndex is case-insensitive and decryptCertificatePii strips internal hash', () => {
  const prevKey = process.env.DATA_ENCRYPTION_KEY;
  process.env.DATA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  try {
    const h1 = blindIndex('Alice@College.EDU');
    const h2 = blindIndex('  alice@college.edu  ');
    assert.equal(h1, h2);
    assert.match(h1, /^[0-9a-f]{64}$/);

    const doc = {
      cert_id: 'CERT-2026-TEST0001',
      recipient_name: 'Alice',
      recipient_email: encryptField('alice@college.edu'),
      recipient_email_hash: h1
    };
    const dec = decryptCertificatePii(doc);
    assert.equal(dec.recipient_email, 'alice@college.edu');
    assert.equal('recipient_email_hash' in dec, false);
    assert.equal(isEncrypted(doc.recipient_email), true, 'Original doc must not be mutated');
  } finally {
    if (prevKey === undefined) delete process.env.DATA_ENCRYPTION_KEY;
    else process.env.DATA_ENCRYPTION_KEY = prevKey;
  }
});
