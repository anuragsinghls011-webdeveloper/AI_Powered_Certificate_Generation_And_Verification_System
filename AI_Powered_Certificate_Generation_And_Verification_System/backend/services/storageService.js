const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

const r2AccountId = process.env.R2_ACCOUNT_ID;
const r2AccessKeyId = process.env.R2_ACCESS_KEY_ID;
const r2SecretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const r2BucketName = process.env.R2_BUCKET_NAME;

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

function buildR2Key(fileName, organizationId) {
  const safeFile = String(fileName || '').replace(/[^A-Za-z0-9._-]+/g, '_');
  if (organizationId) {
    const safeOrg = String(organizationId).replace(/[^A-Za-z0-9._-]+/g, '_');
    return `certificates/${safeOrg}/${safeFile}`;
  }
  return `certificates/${safeFile}`;
}

/**
 * Uploads a PDF to R2 (or saves locally asynchronously if R2 is not configured).
 */
async function uploadPdf(localDirectory, fileName, buffer, organizationId) {
  if (isR2Configured) {
    const key = buildR2Key(fileName, organizationId);
    const command = new PutObjectCommand({
      Bucket: r2BucketName,
      Key: key,
      Body: buffer,
      ContentType: 'application/pdf'
    });
    await s3Client.send(command);
    return `r2://${key}`;
  }
  await fsp.mkdir(localDirectory, { recursive: true });
  const filePath = path.join(localDirectory, fileName);
  try {
    await fsp.writeFile(filePath, buffer, { flag: 'wx', mode: 0o600 });
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
  }
  return filePath;
}

/**
 * Downloads a PDF stream from R2 (or streams from local filesystem).
 */
async function downloadPdfStream(storagePath) {
  if (storagePath.startsWith('r2://')) {
    if (!isR2Configured) throw new Error('R2 is not configured but a cloud certificate was requested.');
    const key = storagePath.slice('r2://'.length);
    const command = new GetObjectCommand({ Bucket: r2BucketName, Key: key });
    const response = await s3Client.send(command);
    return { stream: response.Body, length: response.ContentLength };
  }
  const stats = await fsp.stat(storagePath);
  const stream = fs.createReadStream(storagePath);
  return { stream, length: stats.size };
}

/**
 * Checks if a PDF already exists in R2 via HeadObjectCommand (never downloads the body).
 */
async function checkPdfExists(localDirectory, fileName, organizationId) {
  if (isR2Configured) {
    const candidateKeys = organizationId
      ? [buildR2Key(fileName, organizationId), buildR2Key(fileName)]
      : [buildR2Key(fileName)];
    for (const key of candidateKeys) {
      try {
        await s3Client.send(new HeadObjectCommand({ Bucket: r2BucketName, Key: key }));
        return { exists: true, path: `r2://${key}` };
      } catch (_e) {
        // Check next candidate key
      }
    }
    return { exists: false };
  }
  const filePath = path.join(localDirectory, fileName);
  try {
    await fsp.access(filePath, fs.constants.R_OK);
    return { exists: true, path: filePath };
  } catch (_e) {
    return { exists: false };
  }
}

/**
 * Gets a buffer of an existing PDF (async, non-blocking).
 */
async function getPdfBuffer(storagePath) {
  if (storagePath.startsWith('r2://')) {
    if (!isR2Configured) throw new Error('R2 is not configured.');
    const key = storagePath.slice('r2://'.length);
    const response = await s3Client.send(new GetObjectCommand({ Bucket: r2BucketName, Key: key }));
    return Buffer.from(await response.Body.transformToByteArray());
  }
  return fsp.readFile(storagePath);
}

/**
 * Deletes a PDF from R2 or local disk (best-effort cleanup).
 */
async function deletePdf(storagePath) {
  if (!storagePath) return false;
  try {
    if (storagePath.startsWith('r2://')) {
      if (!isR2Configured) return false;
      const key = storagePath.slice('r2://'.length);
      await s3Client.send(new DeleteObjectCommand({ Bucket: r2BucketName, Key: key }));
      return true;
    }
    await fsp.unlink(storagePath);
    return true;
  } catch (_e) {
    return false;
  }
}

module.exports = {
  uploadPdf,
  downloadPdfStream,
  checkPdfExists,
  getPdfBuffer,
  deletePdf,
  isR2Configured
};
