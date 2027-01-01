const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const config = require('../config/security');

if (!isMainThread) {
  if (workerData && workerData.mode === 'pdf-pool') {
    const { renderCertificatePdfBuffer } = require('../modules/bulkGeneration/certificateRenderer');
    parentPort.on('message', async (msg) => {
      try {
        const buf = await renderCertificatePdfBuffer(msg.template, msg.values, { direct: true });
        parentPort.postMessage({ id: msg.id, result: buf });
      } catch (_err) {
        parentPort.postMessage({ id: msg.id, error: 'Unable to process content within the configured limits.' });
      }
    });
  } else {
    (async () => {
      const result = workerData.kind === 'parse'
        ? await require('../modules/bulkGeneration/spreadsheetParser').parseUpload(Buffer.from(workerData.buffer), workerData.name)
        : await require('../modules/bulkGeneration/certificateRenderer').renderCertificatePdfBuffer(workerData.template, workerData.values, { direct: true });
      parentPort.postMessage({ result });
    })().catch(() => parentPort.postMessage({ error: 'Unable to process content within the configured limits.' }));
  }
}

// Persistent warm PDF worker keeps lazy-loaded fonts & decoded template image buffers hot
// across requests while automatically releasing memory after 60s of inactivity.
const PDF_WORKER_IDLE_MS = 60_000;
let pdfWorker = null;
let pdfIdleTimer = null;
let pdfSeq = 0;
let pdfInflight = 0;
const pdfPending = new Map();

function clearPdfIdleTimer() {
  if (pdfIdleTimer) {
    clearTimeout(pdfIdleTimer);
    pdfIdleTimer = null;
  }
}

function schedulePdfIdleShutdown() {
  clearPdfIdleTimer();
  if (pdfInflight > 0 || !pdfWorker) return;
  pdfIdleTimer = setTimeout(() => {
    if (pdfInflight === 0 && pdfWorker) {
      const old = pdfWorker;
      pdfWorker = null;
      old.terminate().catch(() => {});
    }
  }, PDF_WORKER_IDLE_MS);
  if (pdfIdleTimer.unref) pdfIdleTimer.unref();
}

function destroyPdfWorker(reasonError) {
  clearPdfIdleTimer();
  const old = pdfWorker;
  pdfWorker = null;
  pdfInflight = 0;
  for (const [, entry] of pdfPending) {
    clearTimeout(entry.timer);
    entry.reject(reasonError || new Error('Processing interrupted'));
  }
  pdfPending.clear();
  if (old) old.terminate().catch(() => {});
}

function ensurePdfWorker() {
  if (pdfWorker) return pdfWorker;
  const w = new Worker(__filename, {
    workerData: { mode: 'pdf-pool' },
    resourceLimits: { maxOldGenerationSizeMb: config.workerMemory }
  });
  w.on('message', (msg) => {
    const entry = pdfPending.get(msg.id);
    if (!entry) return;
    pdfPending.delete(msg.id);
    pdfInflight = Math.max(0, pdfInflight - 1);
    clearTimeout(entry.timer);
    if (msg.error) {
      entry.reject(Object.assign(new Error(msg.error), { statusCode: 422 }));
    } else {
      entry.resolve(Buffer.from(msg.result || []));
    }
    schedulePdfIdleShutdown();
  });
  w.on('error', () => {
    destroyPdfWorker(Object.assign(new Error('Processing limit exceeded'), { statusCode: 422 }));
  });
  w.on('exit', () => {
    if (pdfWorker === w) {
      destroyPdfWorker(new Error('Processing interrupted'));
    }
  });
  if (w.unref) w.unref();
  pdfWorker = w;
  return w;
}

function runPdfWarm(payload) {
  return new Promise((resolve, reject) => {
    clearPdfIdleTimer();
    let w;
    try {
      w = ensurePdfWorker();
    } catch (err) {
      return reject(err);
    }
    const id = ++pdfSeq;
    pdfInflight++;
    const timer = setTimeout(() => {
      if (!pdfPending.has(id)) return;
      destroyPdfWorker(Object.assign(new Error('Processing limit exceeded'), { statusCode: 413 }));
    }, config.workTimeout);
    pdfPending.set(id, { resolve, reject, timer });
    w.postMessage({ id, template: payload.template, values: payload.values });
  });
}

function runOneShot(kind, payload) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, {
      workerData: { kind, ...payload },
      resourceLimits: { maxOldGenerationSizeMb: config.workerMemory }
    });
    let settled = false;
    const end = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate().then(() => error ? reject(error) : resolve(value), reject);
    };
    const timer = setTimeout(() => end(Object.assign(new Error('Processing limit exceeded'), { statusCode: 413 })), config.workTimeout);
    worker.once('message', message => end(message.error ? Object.assign(new Error(message.error), { statusCode: 422 }) : null,
      kind === 'pdf' ? Buffer.from(message.result || []) : message.result));
    worker.once('error', () => end(Object.assign(new Error('Processing limit exceeded'), { statusCode: 422 })));
    worker.once('exit', () => { if (!settled) end(new Error('Processing interrupted')); });
  });
}

async function runIsolated(kind, payload) {
  if (kind === 'pdf') {
    return require('./workload').withSlot(kind, () => runPdfWarm(payload));
  }
  return require('./workload').withSlot(kind, () => runOneShot(kind, payload));
}

module.exports = { runIsolated };
