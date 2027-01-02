// Memory-safe image optimizer for certificate PDF rendering and template saves.
//
// Why this exists:
//   PDFKit decodes PNGs (especially 20+ MP transparent PNGs) into raw RGBA bitmaps
//   and re-compresses RGB + alpha streams on EVERY certificate render, which causes
//   100+ MB RAM spikes, multi-megabyte PDFs, and swap thrashing on 1 GiB servers.
//   JPEGs, by contrast, are embedded verbatim (/DCTDecode) with zero decode overhead.
//
//   Using sharp with sequentialRead + cache(false) + concurrency(1), we shrink
//   oversized images ONCE into print-quality JPEG (backgrounds) or bounded PNG
//   (logos/signatures/transparent gradient overlays) and cache the compact Buffers.

const crypto = require('crypto');

let sharp = null;
try {
  sharp = require('sharp');
  // Keep libvips native memory footprint predictable on 512 MiB–1 GiB containers.
  sharp.cache(false);
  sharp.concurrency(1);
} catch {
  sharp = null;
}

const MAX_INPUT_PIXELS = Number(process.env.IMAGE_OPT_MAX_PIXELS) || 60_000_000;
const BG_MAX_WIDTH = Number(process.env.PDF_BG_MAX_WIDTH) || 1980;   // ~180 DPI on 11 in US Letter
const BG_MAX_HEIGHT = Number(process.env.PDF_BG_MAX_HEIGHT) || 1530; // ~180 DPI on 8.5 in US Letter
const BG_JPEG_QUALITY = Number(process.env.PDF_BG_JPEG_QUALITY) || 84;
const BG_PASSTHROUGH_BYTES = 450_000;
const OVERLAY_MAX_DIM = 800;
const SAVE_OPT_THRESHOLD_BYTES = 350_000;

const _optimizedCache = new Map();
const OPTIMIZED_CACHE_MAX_ENTRIES = 6;

function normalizeHexColor(value, fallback = '#ffffff') {
  const s = String(value || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  return fallback;
}

function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  if (!/;base64$/i.test(header)) return null;
  const mimeMatch = /^data:(image\/[a-z0-9.+-]+);base64$/i.exec(header);
  const b64 = dataUrl.slice(commaIdx + 1);
  if (!b64) return null;
  try {
    return {
      mime: mimeMatch ? mimeMatch[1].toLowerCase() : 'image/png',
      buffer: Buffer.from(b64, 'base64')
    };
  } catch {
    return null;
  }
}

function touchCache(key, value) {
  if (_optimizedCache.has(key)) {
    _optimizedCache.delete(key);
  } else if (_optimizedCache.size >= OPTIMIZED_CACHE_MAX_ENTRIES) {
    const oldestKey = _optimizedCache.keys().next().value;
    _optimizedCache.delete(oldestKey);
  }
  _optimizedCache.set(key, value);
}

/**
 * Optimizes an image data URL into a compact PDFKit-ready Buffer (JPEG or PNG).
 *
 * @param {string} dataUrl
 * @param {object} [opts]
 * @param {'background'|'overlay'} [opts.kind='background']
 * @param {string} [opts.backgroundColor='#ffffff']
 * @param {boolean} [opts.preserveAlpha=false]
 * @returns {Promise<{ buffer: Buffer, mime: string, originalBytes: number, outputBytes: number, width: number|null, height: number|null, optimized: boolean } | null>}
 */
async function optimizeImageDataUrl(dataUrl, opts = {}) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;

  const kind = opts.kind === 'overlay' ? 'overlay' : 'background';
  const preserveAlpha = Boolean(opts.preserveAlpha);
  const bgHex = normalizeHexColor(opts.backgroundColor, '#ffffff');
  const maxW = kind === 'background' ? BG_MAX_WIDTH : OVERLAY_MAX_DIM;
  const maxH = kind === 'background' ? BG_MAX_HEIGHT : OVERLAY_MAX_DIM;

  const hash = crypto.createHash('sha256').update(dataUrl).digest('hex');
  const cacheKey = `${kind}:${preserveAlpha ? 1 : 0}:${bgHex}:${hash}`;
  if (_optimizedCache.has(cacheKey)) {
    const hit = _optimizedCache.get(cacheKey);
    touchCache(cacheKey, hit);
    return hit;
  }

  const parsed = parseDataUrl(dataUrl);
  if (!parsed || !parsed.buffer.length) return null;

  const rawBuf = parsed.buffer;
  if (!sharp) {
    const fallback = {
      buffer: rawBuf,
      mime: parsed.mime,
      originalBytes: rawBuf.length,
      outputBytes: rawBuf.length,
      width: null,
      height: null,
      optimized: false
    };
    touchCache(cacheKey, fallback);
    return fallback;
  }

  try {
    const meta = await sharp(rawBuf, { sequentialRead: true, limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    const origW = meta.width || 0;
    const origH = meta.height || 0;
    const format = meta.format || '';
    const isPdfNative = format === 'jpeg' || format === 'png';
    const fitsBounds = origW > 0 && origH > 0 && origW <= maxW && origH <= maxH;

    // Fast pass-through for already-compact JPEGs that fit target dimensions.
    if (format === 'jpeg' && fitsBounds && rawBuf.length <= BG_PASSTHROUGH_BYTES) {
      const result = {
        buffer: rawBuf,
        mime: 'image/jpeg',
        originalBytes: rawBuf.length,
        outputBytes: rawBuf.length,
        width: origW,
        height: origH,
        optimized: false
      };
      touchCache(cacheKey, result);
      return result;
    }

    // Fast pass-through for already-small PNG overlays.
    if (kind === 'overlay' && format === 'png' && fitsBounds && rawBuf.length <= 120_000) {
      const result = {
        buffer: rawBuf,
        mime: 'image/png',
        originalBytes: rawBuf.length,
        outputBytes: rawBuf.length,
        width: origW,
        height: origH,
        optimized: false
      };
      touchCache(cacheKey, result);
      return result;
    }

    let pipeline = sharp(rawBuf, { sequentialRead: true, limitInputPixels: MAX_INPUT_PIXELS })
      .rotate() // Respect EXIF orientation once before stripping metadata
      .resize({
        width: maxW,
        height: maxH,
        fit: 'inside',
        withoutEnlargement: true
      });

    let outMime;
    if (kind === 'overlay' && (meta.hasAlpha || format === 'png')) {
      pipeline = pipeline.png({ compressionLevel: 6, adaptiveFiltering: true });
      outMime = 'image/png';
    } else if (kind === 'background' && preserveAlpha && meta.hasAlpha) {
      pipeline = pipeline.png({ compressionLevel: 6, adaptiveFiltering: true });
      outMime = 'image/png';
    } else {
      // Flatten alpha onto template background color and encode compact JPEG so PDFKit
      // embeds the stream verbatim without decoding or re-deflating pixels per certificate.
      if (meta.hasAlpha) {
        pipeline = pipeline.flatten({ background: bgHex });
      }
      pipeline = pipeline.jpeg({ quality: BG_JPEG_QUALITY, mozjpeg: true });
      outMime = 'image/jpeg';
    }

    const { data: outBuf, info } = await pipeline.toBuffer({ resolveWithObject: true });

    // Avoid inflating an already-tiny PDFKit-compatible image.
    const useOriginal = isPdfNative && fitsBounds && format !== 'png' && outBuf.length >= rawBuf.length;
    const finalBuf = useOriginal ? rawBuf : outBuf;
    const finalMime = useOriginal ? (format === 'jpeg' ? 'image/jpeg' : 'image/png') : outMime;

    const result = {
      buffer: finalBuf,
      mime: finalMime,
      originalBytes: rawBuf.length,
      outputBytes: finalBuf.length,
      width: useOriginal ? origW : (info.width || origW || null),
      height: useOriginal ? origH : (info.height || origH || null),
      optimized: !useOriginal
    };
    touchCache(cacheKey, result);
    return result;
  } catch (err) {
    // Only fall back to raw bytes for PDFKit-native formats; never throw away an otherwise valid render.
    const fallback = {
      buffer: rawBuf,
      mime: parsed.mime,
      originalBytes: rawBuf.length,
      outputBytes: rawBuf.length,
      width: null,
      height: null,
      optimized: false
    };
    console.warn('[ImageOpt] Fallback to raw image buffer:', err.message);
    return fallback;
  }
}

/**
 * Optimizes an uploaded template image data URL before storing in MongoDB so
 * huge PNGs/WebPs never bloat templates, bulk job snapshots, or API responses.
 */
async function optimizeImageForStorage(dataUrl, opts = {}) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return dataUrl;
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return dataUrl;

  const isWebpOrNonNative = parsed.mime !== 'image/jpeg' && parsed.mime !== 'image/png';
  const isLarge = parsed.buffer.length > SAVE_OPT_THRESHOLD_BYTES;
  const kind = opts.kind === 'overlay' ? 'overlay' : 'background';

  // Keep small PNG/JPEG uploads untouched to avoid unnecessary re-encoding.
  if (!isWebpOrNonNative && !isLarge) {
    if (!sharp) return dataUrl;
    try {
      const meta = await sharp(parsed.buffer, { sequentialRead: true, limitInputPixels: MAX_INPUT_PIXELS }).metadata();
      const maxW = kind === 'background' ? BG_MAX_WIDTH : OVERLAY_MAX_DIM;
      const maxH = kind === 'background' ? BG_MAX_HEIGHT : OVERLAY_MAX_DIM;
      if ((meta.width || 0) <= maxW && (meta.height || 0) <= maxH) {
        return dataUrl;
      }
    } catch {
      return dataUrl;
    }
  }

  const optimized = await optimizeImageDataUrl(dataUrl, opts);
  if (!optimized || !optimized.optimized) return dataUrl;
  if (!isWebpOrNonNative && optimized.outputBytes >= optimized.originalBytes) return dataUrl;
  return `data:${optimized.mime};base64,${optimized.buffer.toString('base64')}`;
}

/**
 * Pre-optimizes all image assets on a template ONCE (per bulk job or render),
 * returning an O(1) lookup Map keyed by exact data URL string so repeated renders
 * do zero SHA-256 hashing, zero base64 decoding, and zero PNG decompression.
 */
async function prepareTemplateAssets(template) {
  const bySource = new Map();
  let originalBytes = 0;
  let outputBytes = 0;
  let optimizedCount = 0;
  if (!template || typeof template !== 'object') {
    return { bySource, stats: { originalBytes, outputBytes, optimizedCount, assetCount: 0 } };
  }

  const bgColor = template.background_color || '#ffffff';
  const preserveBgAlpha = Boolean(template.gradient_enabled);

  if (typeof template.background_image === 'string' && template.background_image.startsWith('data:image/')) {
    const asset = await optimizeImageDataUrl(template.background_image, {
      kind: 'background',
      backgroundColor: bgColor,
      preserveAlpha: preserveBgAlpha
    });
    if (asset) {
      bySource.set(template.background_image, asset.buffer);
      originalBytes += asset.originalBytes;
      outputBytes += asset.outputBytes;
      if (asset.optimized) optimizedCount++;
    }
  }

  const fields = Array.isArray(template.fields) ? template.fields : [];
  for (const field of fields) {
    if (!field || field.visible === false) continue;
    if (field.type !== 'signature_image' && field.type !== 'logo_image') continue;
    if (typeof field.image !== 'string' || !field.image.startsWith('data:image/')) continue;
    if (bySource.has(field.image)) continue;

    const asset = await optimizeImageDataUrl(field.image, {
      kind: 'overlay',
      backgroundColor: bgColor,
      preserveAlpha: true
    });
    if (asset) {
      bySource.set(field.image, asset.buffer);
      originalBytes += asset.originalBytes;
      outputBytes += asset.outputBytes;
      if (asset.optimized) optimizedCount++;
    }
  }

  return {
    bySource,
    stats: { originalBytes, outputBytes, optimizedCount, assetCount: bySource.size }
  };
}

function clearImageOptimizerCache() {
  _optimizedCache.clear();
}

module.exports = {
  optimizeImageDataUrl,
  optimizeImageForStorage,
  prepareTemplateAssets,
  clearImageOptimizerCache,
  BG_MAX_WIDTH,
  BG_MAX_HEIGHT,
  OVERLAY_MAX_DIM,
  isSharpAvailable: () => Boolean(sharp)
};
