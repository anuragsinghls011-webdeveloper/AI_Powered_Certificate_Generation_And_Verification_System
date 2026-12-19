const crypto = require('crypto');
const { renderCertificatePdfBuffer } = require('../modules/bulkGeneration/certificateRenderer');
const { sendEmail } = require('../utils/emailService');
const { certificateTemplate } = require('./emailTemplates');
const { decryptCertificatePii } = require('../utils/crypto');

function certificateValues(cert) {
  const safeCert = decryptCertificatePii(cert);
  return {
    recipient_name: safeCert.recipient_name,
    email: safeCert.recipient_email,
    event_title: safeCert.event_title,
    issue_date: safeCert.issue_date,
    certificate_id: safeCert.cert_id,
    verification_url: safeCert.verification_url,
    issuer_name: safeCert.issuer_name,
    issuer_title: safeCert.issuer_title,
    rank: safeCert.role,
    score: safeCert.grade,
    qr_code_b64: safeCert.qr_code_b64
  };
}

async function deliverCertificate({ cert, template, pdfBuffer }) {
  const safeCert = decryptCertificatePii(cert);
  if (safeCert.status === 'Revoked') return { delivered: false, skipped: true, error: 'Certificate revoked' };
  if (!safeCert.recipient_email) return { delivered: false, skipped: true, error: 'Recipient email is missing' };
  const pdf = pdfBuffer || await renderCertificatePdfBuffer(template, certificateValues(safeCert));
  const content = certificateTemplate({
    recipientName: safeCert.recipient_name,
    eventTitle: safeCert.event_title,
    certificateId: safeCert.cert_id,
    verificationUrl: safeCert.verification_url
  });
  
  const pdfHash = crypto.createHash('sha256').update(pdf).digest('hex').substring(0, 12);
  
  return sendEmail({
    to: safeCert.recipient_email,
    ...content,
    attachments: [{ filename: `${safeCert.cert_id}.pdf`, content: pdf }],
    idempotencyKey: `certificate/${safeCert.cert_id}/delivery-${pdfHash}`
  });
}

module.exports = { deliverCertificate, certificateValues };
