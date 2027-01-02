const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const {
  optimizeImageDataUrl,
  optimizeImageForStorage,
  prepareTemplateAssets,
  clearImageOptimizerCache,
  BG_MAX_WIDTH,
  BG_MAX_HEIGHT,
  OVERLAY_MAX_DIM,
  isSharpAvailable
} = require('../modules/bulkGeneration/imageOptimizer');
const { renderCertificatePdfBuffer } = require('../modules/bulkGeneration/certificateRenderer');

async function makeGradientPng(width, height, alpha = 255) {
  const buf = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 24, g: 58, b: 138, alpha: alpha / 255 }
    }
  })
    .png({ compressionLevel: 1 })
    .toBuffer();
  return `data:image/png;base64,${buf.toString('base64')}`;
}

test('sharp is available in runtime environment', () => {
  assert.equal(isSharpAvailable(), true);
});

test('shrinks oversized 6000x4327 transparent PNG background into compact JPEG', async () => {
  clearImageOptimizerCache();
  const hugeDataUrl = await makeGradientPng(6000, 4327, 200);
  const res = await optimizeImageDataUrl(hugeDataUrl, {
    kind: 'background',
    backgroundColor: '#ffffff',
    preserveAlpha: false
  });
  assert.ok(res);
  assert.equal(res.mime, 'image/jpeg');
  assert.equal(res.optimized, true);
  assert.ok(res.width <= BG_MAX_WIDTH, `width ${res.width} <= ${BG_MAX_WIDTH}`);
  assert.ok(res.height <= BG_MAX_HEIGHT, `height ${res.height} <= ${BG_MAX_HEIGHT}`);
  // JPEG SOI marker 0xFF 0xD8
  assert.equal(res.buffer[0], 0xff);
  assert.equal(res.buffer[1], 0xd8);
  assert.ok(res.outputBytes < res.originalBytes, 'optimized JPEG should be smaller than raw PNG');
  assert.ok(res.outputBytes < 200_000, `expected compact JPEG, got ${res.outputBytes} bytes`);
});

test('preserves PNG alpha for transparent overlay logo and caps dimensions to 800px', async () => {
  clearImageOptimizerCache();
  const bigLogo = await makeGradientPng(2000, 1200, 128);
  const res = await optimizeImageDataUrl(bigLogo, { kind: 'overlay', preserveAlpha: true });
  assert.ok(res);
  assert.equal(res.mime, 'image/png');
  assert.ok(res.width <= OVERLAY_MAX_DIM);
  assert.ok(res.height <= OVERLAY_MAX_DIM);
  // PNG magic bytes 89 50 4E 47
  assert.deepEqual([...res.buffer.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  const meta = await sharp(res.buffer).metadata();
  assert.equal(meta.hasAlpha, true);
});

test('preserves PNG alpha for gradient backgrounds while still resizing', async () => {
  clearImageOptimizerCache();
  const bigPng = await makeGradientPng(3200, 2200, 128);
  const res = await optimizeImageDataUrl(bigPng, {
    kind: 'background',
    backgroundColor: '#0f172a',
    preserveAlpha: true
  });
  assert.ok(res);
  assert.equal(res.mime, 'image/png');
  assert.ok(res.width <= BG_MAX_WIDTH);
  assert.ok(res.height <= BG_MAX_HEIGHT);
});

test('converts WebP background into PDFKit-native JPEG for storage', async () => {
  clearImageOptimizerCache();
  const webpBuf = await sharp({
    create: { width: 1200, height: 850, channels: 3, background: { r: 30, g: 64, b: 175 } }
  }).webp({ quality: 80 }).toBuffer();
  const dataUrl = `data:image/webp;base64,${webpBuf.toString('base64')}`;
  const stored = await optimizeImageForStorage(dataUrl, { kind: 'background' });
  assert.ok(stored.startsWith('data:image/jpeg;base64,'));
});

test('keeps small PNG untouched in optimizeImageForStorage', async () => {
  clearImageOptimizerCache();
  const tiny = await makeGradientPng(64, 64, 255);
  const stored = await optimizeImageForStorage(tiny, { kind: 'overlay' });
  assert.equal(stored, tiny);
});

test('prepareTemplateAssets + renderCertificatePdfBuffer produce compact fast PDFs for 6000x4327 PNG', async () => {
  clearImageOptimizerCache();
  const hugeDataUrl = await makeGradientPng(6000, 4327, 220);
  const template = {
    background_color: '#ffffff',
    background_image: hugeDataUrl,
    fields: [
      { type: 'recipient_name', x: 96, y: 180, width: 600, fontSize: 36, fontFamily: 'Helvetica', fontWeight: 'bold', textAlign: 'center', color: '#111827', visible: true },
      { type: 'event_title', x: 96, y: 260, width: 600, fontSize: 20, fontFamily: 'Helvetica', textAlign: 'center', color: '#1e3a8a', visible: true }
    ]
  };

  const tPrep = Date.now();
  const preparedAssets = await prepareTemplateAssets(template);
  const prepMs = Date.now() - tPrep;
  assert.equal(preparedAssets.stats.assetCount, 1);
  assert.ok(preparedAssets.stats.outputBytes < 200_000);

  const t0 = Date.now();
  let lastPdf = null;
  for (let i = 0; i < 10; i++) {
    lastPdf = await renderCertificatePdfBuffer(
      template,
      { recipient_name: `Student ${i}`, event_title: 'Optimization Benchmark' },
      { direct: true, preparedAssets }
    );
  }
  const renderMs = Date.now() - t0;
  assert.equal(lastPdf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(lastPdf.length < 300_000, `expected <300KB PDF, got ${lastPdf.length} bytes`);
  assert.ok(prepMs < 15000, `prep took too long: ${prepMs}ms`);
  console.log(`[Bench] 6000x4327 PNG prep=${prepMs}ms (${Math.round(preparedAssets.stats.originalBytes / 1024)}KB->${Math.round(preparedAssets.stats.outputBytes / 1024)}KB), 10 PDFs=${renderMs}ms (${(renderMs / 10).toFixed(1)}ms/cert), pdf=${Math.round(lastPdf.length / 1024)}KB`);
});
