const { getTemplatesCol } = require('../config/db');
const { uuidv4 } = require('../utils/helpers');
const { scope, templateScope, scoped } = require('../utils/tenant');
const config = require('../config/security');
const {
  renderCertificatePdfBuffer,
  sampleCertificateValues
} = require('../modules/bulkGeneration/certificateRenderer');
const { optimizeImageForStorage } = require('../modules/bulkGeneration/imageOptimizer');

// Template keys the API accepts, with the default applied on create.
// Anything not listed here is ignored, so clients cannot inject arbitrary keys.
const TEMPLATE_DEFAULTS = {
  name: 'Custom Template',
  style: 'modern',
  description: '',
  category: 'General',
  tags: [],
  primary_color: '#2563eb',
  secondary_color: '#06b6d4',
  // Border
  border_style: 'double',
  border_width: 4,
  corner_radius: 0,
  accent_ring: true,
  // Background
  background_color: '#ffffff',
  background_image: '',
  background_fit: 'stretch',
  background_opacity: 1,
  gradient_enabled: false,
  gradient_from: '#ffffff',
  gradient_to: '#e2e8f0',
  gradient_angle: 90,
  // Watermark
  watermark_text: '',
  watermark_color: '#94a3b8',
  watermark_opacity: 0.08,
  watermark_size: 72,
  // Signature block
  issuer_name: 'Dean of Academic Affairs',
  issuer_title: 'University Chancellor',
  fields: []
};

const TEMPLATE_KEYS = Object.keys(TEMPLATE_DEFAULTS);

function coerce(key, value) {
  if (key === 'tags') return Array.isArray(value) ? value.map(String) : [];
  if (key === 'fields') return Array.isArray(value) ? value : [];
  return value;
}

/**
 * Builds a full template document, filling every whitelisted key with its default.
 * Used on create.
 */
function normalizeTemplate(body = {}) {
  validateTemplateBudget(body);
  const out = {};
  for (const key of TEMPLATE_KEYS) {
    out[key] = body[key] === undefined ? TEMPLATE_DEFAULTS[key] : coerce(key, body[key]);
  }
  return out;
}

/**
 * Builds a partial update containing only the whitelisted keys the caller sent,
 * so a request that omits a key leaves the stored value alone.
 */
function templatePatch(body = {}) {
  validateTemplateBudget(body);
  const patch = {};
  for (const key of TEMPLATE_KEYS) {
    if (body[key] !== undefined) patch[key] = coerce(key, body[key]);
  }
  return patch;
}

// GET /api/templates
async function getAllTemplates(req, res) {
  try {
    const projection = req.query.view === 'picker'
      ? { _id: 0, id: 1, name: 1, organization_id: 1, issuer_name: 1, primary_color: 1,
        secondary_color: 1, border_style: 1, field_count: { $size: { $ifNull: ['$fields', []] } } }
      : { _id: 0 };
    const templates = await getTemplatesCol().find(templateScope(req), { projection }).toArray();
    res.json(templates.map(t => ({ ...t, read_only: !t.organization_id })));
  } catch (err) {
    if (!err.statusCode) console.error('[TemplateCtrl]', err.message || err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to load templates' });
  }
}

// GET /api/templates/:id
async function getTemplateById(req, res) {
  try {
    const template = await getTemplatesCol().findOne(scoped({ id: req.params.id }, templateScope(req)), { projection: { _id: 0 } });
    if (!template) return res.status(404).json({ error: 'Template not found' });
    res.json({ ...template, read_only: !template.organization_id });
  } catch (err) {
    if (!err.statusCode) console.error('[TemplateCtrl]', err.message || err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to load template' });
  }
}

async function optimizeTemplateImages(templateObj, existing = {}) {
  const bgColor = templateObj.background_color !== undefined ? templateObj.background_color : (existing.background_color || '#ffffff');
  const gradientEnabled = templateObj.gradient_enabled !== undefined ? Boolean(templateObj.gradient_enabled) : Boolean(existing.gradient_enabled);

  if (typeof templateObj.background_image === 'string' && templateObj.background_image.startsWith('data:image/')) {
    templateObj.background_image = await optimizeImageForStorage(templateObj.background_image, {
      kind: 'background',
      backgroundColor: bgColor,
      preserveAlpha: gradientEnabled
    });
  }

  if (Array.isArray(templateObj.fields)) {
    const nextFields = [];
    for (const field of templateObj.fields) {
      if (
        field &&
        typeof field.image === 'string' &&
        field.image.startsWith('data:image/') &&
        (field.type === 'signature_image' || field.type === 'logo_image')
      ) {
        const optimized = await optimizeImageForStorage(field.image, {
          kind: 'overlay',
          backgroundColor: bgColor,
          preserveAlpha: true
        });
        nextFields.push(optimized === field.image ? field : { ...field, image: optimized });
      } else {
        nextFields.push(field);
      }
    }
    templateObj.fields = nextFields;
  }
  return templateObj;
}

// POST /api/templates
async function createTemplate(req, res) {
  try {
    const normalized = normalizeTemplate(req.body);
    await optimizeTemplateImages(normalized);
    const template = {
      id: uuidv4(),
      organization_id: req.organization.id,
      created_by: req.user.id,
      ...normalized,
      created_at: new Date().toISOString()
    };
    await getTemplatesCol().insertOne(template);
    const { _id, ...cleanTpl } = template;
    res.json({ message: 'Template created successfully', template: cleanTpl });
  } catch (err) {
    if (!err.statusCode) console.error('[TemplateCtrl]', err.message || err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to create template' });
  }
}

// PUT /api/templates/:id
async function updateTemplate(req, res) {
  try {
    const patch = templatePatch(req.body);
    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: 'No updatable template fields provided' });
    }
    const existing = (patch.background_image !== undefined || patch.fields !== undefined)
      ? await getTemplatesCol().findOne({ ...scope(req), id: req.params.id }, { projection: { background_color: 1, gradient_enabled: 1 } })
      : null;
    if (patch.background_image !== undefined || patch.fields !== undefined) {
      await optimizeTemplateImages(patch, existing || {});
    }
    patch.updated_at = new Date().toISOString();

    const result = await getTemplatesCol().findOneAndUpdate(
      { ...scope(req), id: req.params.id },
      { $set: patch },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
    const updated = result && (result.value !== undefined ? result.value : result);
    if (!updated) return res.status(404).json({ error: 'Template not found' });

    res.json({ message: 'Template updated successfully', template: updated });
  } catch (err) {
    if (!err.statusCode) console.error('[TemplateCtrl]', err.message || err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to update template' });
  }
}

// DELETE /api/templates/:id
async function deleteTemplate(req, res) {
  try {
    const result = await getTemplatesCol().deleteOne({ ...scope(req), id: req.params.id });
    if (result.deletedCount === 0) return res.status(404).json({ error: 'Template not found' });
    res.json({ message: 'Template deleted successfully' });
  } catch (err) {
    if (!err.statusCode) console.error('[TemplateCtrl]', err.message || err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to delete template' });
  }
}

// POST /api/templates/preview-pdf
// Renders an arbitrary (possibly unsaved) template with sample data. Powers the
// Design Studio's "Preview PDF" button, so nothing has to be saved to be checked.
async function previewTemplatePdf(req, res) {
  try {
    const template = normalizeTemplate(req.body || {});
    const values = sampleCertificateValues(req.body && req.body.sample_values);
    const buffer = await renderCertificatePdfBuffer(template, values);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename=template-preview.pdf');
    res.setHeader('Content-Length', buffer.length);
    res.end(buffer);
  } catch (err) {
    if (!err.statusCode) console.error('[TemplateCtrl]', err.message || err);
    res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Unable to preview template' });
  }
}

function validateTemplateBudget(body) {
  if (body.fields !== undefined) {
    if (!Array.isArray(body.fields) || body.fields.length > config.templateFields) {
      throw Object.assign(new Error('Template field limit exceeded'), { statusCode: 413 });
    }
    if (body.fields.some(f => !f || typeof f !== 'object' || Array.isArray(f))) {
      throw Object.assign(new Error('Invalid template field entry'), { statusCode: 400 });
    }
  }
  const images = [body.background_image, ...((Array.isArray(body.fields) ? body.fields : []).map(f => f.image))];
  for (const image of images) {
    if (!image) continue;
    if (typeof image !== 'string') {
      throw Object.assign(new Error('Invalid template image format'), { statusCode: 400 });
    }
    if (!image.startsWith('data:image/') && !/^https:\/\//i.test(image)) {
      throw Object.assign(new Error('Only data:image URLs or HTTPS image links are allowed'), { statusCode: 400 });
    }
    if (Buffer.byteLength(image) > Math.ceil(config.imageBytes * 4 / 3) + 100) {
      throw Object.assign(new Error('Template image limit exceeded'), { statusCode: 413 });
    }
    if (image.startsWith('data:image')) {
      try {
        const buffer = Buffer.from(image.split(',')[1] || '', 'base64');
        const { width, height } = require('image-size').imageSize(buffer);
        if (!width || !height || width * height > config.imagePixels) throw new Error('Image pixel limit');
      } catch { throw Object.assign(new Error('Invalid image or image pixel limit exceeded'), { statusCode: 413 }); }
    }
  }
}
module.exports = {
  getAllTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  previewTemplatePdf,
  normalizeTemplate,
  TEMPLATE_DEFAULTS
};
