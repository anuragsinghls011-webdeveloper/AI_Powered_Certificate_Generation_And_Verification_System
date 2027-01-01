const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

const r2AccountId = (process.env.R2_ACCOUNT_ID || '').trim();
const r2AccessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
const r2SecretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
const r2BucketName = (process.env.R2_BUCKET_NAME || '').trim();
const r2PublicBaseUrl = (process.env.R2_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');

const isR2Configured = Boolean(r2AccountId && r2AccessKeyId && r2SecretAccessKey && r2BucketName);

let s3Client = null;
if (isR2Configured) {
  s3Client = new S3Client({
    region: 'auto',
    endpoint: `https://${r2AccountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: r2AccessKeyId,
      secretAccessKey: r2SecretAccessKey
    }
  });
}

function sanitizeSegment(value, fallback = 'item') {
  const cleaned = String(value || '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^\.+/, '');
  return cleaned || fallback;
}

function buildR2Key(fileName, organizationId, folder = 'certificates') {
  const safeFolder = sanitizeSegment(folder, 'certificates');
  const safeFile = sanitizeSegment(fileName, 'file.bin');
  if (organizationId) {
    const safeOrg = sanitizeSegment(organizationId, 'org');
    return `${safeFolder}/${safeOrg}/${safeFile}`;
  }
  return `${safeFolder}/${safeFile}`;
}

function assertSafeR2Key(key, organizationId) {
  if (!key || key.includes('..') || key.startsWith('/') || key.includes('\\')) {
    throw new Error('Invalid cloud storage key.');
  }
  if (organizationId) {
    const safeOrg = sanitizeSegment(organizationId, '');
    const parts = key.split('/');
    // Expect `<folder>/<safeOrg>/<file>` when organization scoping is requested
    if (!safeOrg || parts.length < 3 || parts[1] !== safeOrg) {
      throw new Error('Cross-tenant storage access denied.');
    }
  }
}

function resolveContainedLocalPath(targetPath, baseDirectory) {
  const resolvedBase = path.resolve(baseDirectory || process.env.CERT_STORAGE_DIR || path.join(__dirname, '..', 'storage', 'certificates'));
  const resolvedTarget = path.resolve(targetPath);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid local storage path.');
  }
  return resolvedTarget;
}

function getPublicAssetUrl(storagePath) {
  if (!r2PublicBaseUrl || !storagePath || !storagePath.startsWith('r2://')) return null;
  const key = storagePath.slice('r2://'.length);
  if (key.includes('..') || key.startsWith('/')) return null;
  return `${r2PublicBaseUrl}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

function getStorageStatus() {
  return {
    provider: isR2Configured ? 'r2' : 'local',
    configured: isR2Configured,
    bucket: isR2Configured ? r2BucketName : null,
    publicBaseUrlConfigured: Boolean(r2PublicBaseUrl)
  };
}

/**
 * Uploads a non-PDF asset (template background, logo, signature, AI frame) to R2 (or local fallback).
 */
async function uploadAsset(folder, fileName, buffer, contentType, organizationId, localBaseDir) {
  const allowedFolders = new Set(['templates', 'ai-frames', 'assets', 'uploads']);
  const safeFolder = allowedFolders.has(folder) ? folder : 'assets';
  const safeFile = sanitizeSegment(fileName, 'asset.bin');

  if (isR2Configured) {
    const key = buildR2Key(safeFile, organizationId, safeFolder);
    await s3Client.send(new PutObjectCommand({
      Bucket: r2BucketName,
      Key: key,
      Body: buffer,
      ContentType: contentType || 'application/octet-stream',
      CacheControl: safeFolder === 'ai-frames' || safeFolder === 'templates'
        ? 'public, max-age=31536000, immutable'
        : 'private, max-age=0, no-cache'
    }));
    const storagePath = `r2://${key}`;
    return {
      path: storagePath,
      key,
      publicUrl: safeFolder === 'uploads' ? null : getPublicAssetUrl(storagePath)
    };
  }

  const baseDir = localBaseDir || path.join(process.env.CERT_STORAGE_DIR || path.join(__dirname, '..', 'storage', 'certificates'), '..', safeFolder);
  const targetDir = organizationId ? path.join(baseDir, sanitizeSegment(organizationId, 'org')) : baseDir;
  await fsp.mkdir(targetDir, { recursive: true });
  const filePath = resolveContainedLocalPath(path.join(targetDir, safeFile), baseDir);
  await fsp.writeFile(filePath, buffer, { mode: 0o600 });
  return { path: filePath, key: null, publicUrl: null };
}

/**
 * Uploads a PDF to R2 (or saves locally asynchronously if R2 is not configured yet).
 */
async function uploadPdf(localDirectory, fileName, buffer, organizationId) {
  const safeFile = sanitizeSegment(fileName, 'certificate.pdf');
  if (isR2Configured) {
    const key = buildR2Key(safeFile, organizationId, 'certificates');
    await s3Client.send(new PutObjectCommand({
      Bucket: r2BucketName,
      Key: key,
      Body: buffer,
      ContentType: 'application/pdf'
    }));
    return `r2://${key}`;
  }
  await fsp.mkdir(localDirectory, { recursive: true });
  const filePath = resolveContainedLocalPath(path.join(localDirectory, safeFile), localDirectory);
  try {
    await fsp.writeFile(filePath, buffer, { flag: 'wx', mode: 0o600 });
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
  }
  return filePath;
}

/**
 * Downloads a PDF stream from R2 (or streams from contained local filesystem path).
 */
async function downloadPdfStream(storagePath, organizationId) {
  if (!storagePath || typeof storagePath !== 'string') {
    throw new Error('Storage path is required.');
  }
  if (storagePath.startsWith('r2://')) {
    if (!isR2Configured) throw new Error('R2 is not configured but a cloud certificate was requested.');
    const key = storagePath.slice('r2://'.length);
    assertSafeR2Key(key, organizationId);
    const response = await s3Client.send(new GetObjectCommand({ Bucket: r2BucketName, Key: key }));
    return { stream: response.Body, length: response.ContentLength };
  }
  const safePath = resolveContainedLocalPath(storagePath, process.env.CERT_STORAGE_DIR);
  const stats = await fsp.stat(safePath);
  const stream = fs.createReadStream(safePath);
  return { stream, length: stats.size };
}

/**
 * Checks if a PDF already exists in R2 via HeadObjectCommand (strictly tenant-scoped when organizationId is passed).
 */
async function checkPdfExists(localDirectory, fileName, organizationId) {
  const safeFile = sanitizeSegment(fileName, 'certificate.pdf');
  if (isR2Configured) {
    const key = buildR2Key(safeFile, organizationId, 'certificates');
    try {
      await s3Client.send(new HeadObjectCommand({ Bucket: r2BucketName, Key: key }));
      return { exists: true, path: `r2://${key}` };
    } catch (_e) {
      return { exists: false };
    }
  }
  const filePath = resolveContainedLocalPath(path.join(localDirectory, safeFile), localDirectory);
  try {
    await fsp.access(filePath, fs.constants.R_OK);
    return { exists: true, path: filePath };
  } catch (_e) {
    return { exists: false };
  }
}

/**
 * Gets a buffer of an existing PDF (async, non-blocking, tenant-contained).
 */
async function getPdfBuffer(storagePath, organizationId) {
  if (!storagePath || typeof storagePath !== 'string') {
    throw new Error('Storage path is required.');
  }
  if (storagePath.startsWith('r2://')) {
    if (!isR2Configured) throw new Error('R2 is not configured.');
    const key = storagePath.slice('r2://'.length);
    assertSafeR2Key(key, organizationId);
    const response = await s3Client.send(new GetObjectCommand({ Bucket: r2BucketName, Key: key }));
    return Buffer.from(await response.Body.transformToByteArray());
  }
  const safePath = resolveContainedLocalPath(storagePath, process.env.CERT_STORAGE_DIR);
  return fsp.readFile(safePath);
}

/**
 * Deletes a PDF/asset from R2 or local disk (best-effort cleanup, containment enforced).
 */
async function deletePdf(storagePath, organizationId) {
  if (!storagePath || typeof storagePath !== 'string') return false;
  try {
    if (storagePath.startsWith('r2://')) {
      if (!isR2Configured) return false;
      const key = storagePath.slice('r2://'.length);
      assertSafeR2Key(key, organizationId);
      await s3Client.send(new DeleteObjectCommand({ Bucket: r2BucketName, Key: key }));
      return true;
    }
    const safePath = resolveContainedLocalPath(storagePath, process.env.CERT_STORAGE_DIR);
    await fsp.unlink(safePath);
    return true;
  } catch (_e) {
    return false;
  }
}

module.exports = {
  uploadPdf,
  uploadAsset,
  downloadPdfStream,
  checkPdfExists,
  getPdfBuffer,
  deletePdf,
  getPublicAssetUrl,
  getStorageStatus,
  isR2Configured
};
