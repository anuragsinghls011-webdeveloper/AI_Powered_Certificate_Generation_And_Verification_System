import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Download } from 'lucide-react';
import CertificateSurface from '../../studio/CertificateSurface';
import { PAGE_W, PAGE_H } from '../../studio/constants';

export default function PreviewModal({ cert: row, onClose, apiBase }) {
  const [details, setDetails] = useState(null);
  const [failed, setFailed] = useState(false);
  const containerRef = useRef(null);
  const [scale, setScale] = useState(() => {
    if (typeof window === 'undefined') return 0.78;
    const estWidth = Math.max(240, Math.min(window.innerWidth - 56, 820));
    const estHeight = Math.max(200, window.innerHeight * 0.62);
    return Math.min(0.78, Math.max(0.25, Math.min(estWidth / PAGE_W, estHeight / PAGE_H)));
  });

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const templateRequest = row.template_id ? axios.get(apiBase + '/templates/' + encodeURIComponent(row.template_id), options)
      .catch(err => { if (err.response?.status === 404) return null; throw err; }) : null;
    Promise.all([axios.get(apiBase + '/certificates/' + encodeURIComponent(row.cert_id), options), templateRequest])
      .then(([certificate, template]) => { if (!controller.signal.aborted) setDetails({ cert: certificate.data, template: template?.data }); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [row.cert_id, row.template_id, apiBase]);

  const { cert, template } = details || {};

  useEffect(() => {
    if (!template || !containerRef.current) return;
    const updateScale = () => {
      const el = containerRef.current;
      if (!el) return;
      const availableW = Math.max(200, el.clientWidth - 4);
      const availableH = Math.max(200, window.innerHeight * 0.65);
      const next = Math.min(0.78, Math.max(0.25, Math.min(availableW / PAGE_W, availableH / PAGE_H)));
      setScale(Math.round(next * 1000) / 1000);
    };
    updateScale();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScale) : null;
    if (ro) ro.observe(containerRef.current);
    window.addEventListener('resize', updateScale);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [template]);

  return (
    <div data-testid="certificate-preview-modal" className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl max-w-4xl w-full max-h-[92dvh] overflow-y-auto px-3 pb-4 pt-12 sm:p-8 relative border-4 sm:border-8 border-slate-900">
        <button 
          data-testid="close-preview-modal"
          onClick={onClose}
          aria-label="Close certificate preview"
          className="absolute top-2.5 right-2.5 sm:top-4 sm:right-4 bg-slate-100 text-slate-700 hover:bg-slate-200 w-8 h-8 sm:w-9 sm:h-9 rounded-full font-bold transition z-10 flex items-center justify-center shadow-sm"
        >
          ✕
        </button>

        {!cert ? <p role="status" className="py-10 text-center text-sm text-slate-500">{failed ? 'Unable to load certificate preview.' : 'Loading certificate...'}</p> : template ? (
          <div ref={containerRef} className="w-full flex justify-center items-center py-1 sm:py-2 overflow-hidden">
            <div className="shadow-lg border border-slate-200 rounded-sm bg-white shrink-0">
              <CertificateSurface template={template} cert={cert} scale={scale} interactive={false} />
            </div>
          </div>
        ) : (
          <div className="text-center p-5 sm:p-8 border-4 border-amber-500/80 rounded-2xl bg-gradient-to-br from-amber-50/30 via-white to-blue-50/30 relative">
            <div className="flex justify-center sm:block sm:absolute sm:top-4 sm:left-4 mb-3 sm:mb-0">
              <img src={`data:image/png;base64,${cert.qr_code_b64}`} alt="QR" className="w-20 h-20 border border-slate-300 rounded shadow-sm" />
            </div>

            <span className="inline-block text-xs font-mono bg-slate-200 text-slate-700 px-3 py-1 rounded-full break-all">{cert.cert_id}</span>
            
            <h2 className="text-xl sm:text-3xl font-bold font-serif text-brand-900 mt-4 tracking-wider">CERTIFICATE OF RECOGNITION</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 uppercase tracking-widest font-medium">This is proudly presented to</p>

            <h3 className="text-2xl sm:text-4xl font-bold font-serif text-slate-900 my-4 border-b-2 border-brand-600/30 pb-2 inline-block px-4 sm:px-10 break-words">
              {cert.recipient_name}
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto mt-2">
              For successfully participating with distinction as <span className="font-bold text-brand-600">{cert.role}</span> in the college event:
            </p>

            <h4 className="text-lg sm:text-2xl font-bold text-slate-900 mt-2 font-serif break-words">{cert.event_title}</h4>
            <p className="text-xs text-slate-500 mt-1">{cert.grade}</p>

            <div className="mt-8 sm:mt-12 flex flex-col sm:flex-row justify-between items-center sm:items-end gap-6 sm:px-12">
              <div className="text-center">
                <div className="w-40 border-b border-slate-400 mb-1 mx-auto"></div>
                <p className="font-bold text-xs text-slate-800">{cert.issuer_name}</p>
                <p className="text-[10px] text-slate-500">{cert.issuer_title}</p>
              </div>
              <div className="text-center">
                <p className="text-xs font-semibold text-emerald-600">Issued: {cert.issue_date}</p>
                <p className="text-[10px] text-slate-400">CampusCert Secure System</p>
              </div>
              <div className="text-center">
                <div className="w-40 border-b border-slate-400 mb-1 mx-auto"></div>
                <p className="font-bold text-xs text-slate-800">Authorized Signatory</p>
                <p className="text-[10px] text-slate-500">College Academic Council</p>
              </div>
            </div>
          </div>
        )}

        <div className="mt-5 sm:mt-6 flex flex-col sm:flex-row justify-end gap-2.5 sm:gap-3">
          {cert && cert.status !== 'Revoked' && <button
            onClick={() => {
              import('../../services/api').then(module => {
                module.downloadCertificatePdf(cert.cert_id);
              });
            }}
            className="w-full sm:w-auto justify-center px-6 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl text-sm hover:bg-emerald-700 transition flex items-center gap-2"
          >
            <Download className="w-4 h-4" /> Download PDF
          </button>}
          <button 
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm hover:bg-slate-300 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
