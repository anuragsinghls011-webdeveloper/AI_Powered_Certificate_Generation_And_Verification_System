import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  ShieldCheck, CheckCircle2, AlertTriangle, Download, Linkedin, Twitter, Loader2
} from 'lucide-react';

export default function VerifyPage({ apiBase }) {
  const [verifySearchId, setVerifySearchId] = useState('');
  const [verifiedCert, setVerifiedCert] = useState(null);
  const [verifyError, setVerifyError] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef(null);
  const revoked = verifiedCert?.status === 'Revoked';

  const performVerification = useCallback(async (certId) => {
    const trimmed = String(certId || '').trim();
    if (!trimmed) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setVerifyError('');
    setVerifiedCert(null);
    setLoading(true);
    try {
      const res = await axios.get(`${apiBase}/verify/${encodeURIComponent(trimmed)}`, { signal: controller.signal });
      if (!controller.signal.aborted) setVerifiedCert(res.data);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      if (!controller.signal.aborted) {
        setVerifyError(err.response?.data?.error || 'Certificate not found or ID is invalid. Please check and try again.');
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (verifiedCert) {
      document.title = `Verified: ${verifiedCert.recipient_name} — ${verifiedCert.event_title} | CampusCert Pro`;
    } else {
      document.title = 'CampusCert Pro — Secure Certificate Generation & Verification';
    }
    return () => {
      document.title = 'CampusCert Pro — Secure Certificate Generation & Verification';
    };
  }, [verifiedCert]);

  // Auto-detect certificate ID from URL on mount
  useEffect(() => {
    const path = window.location.pathname;
    const parts = path.split('/').filter(Boolean);
    const verifyIdx = parts.indexOf('verify');
    let targetId = '';
    if (verifyIdx !== -1 && parts[verifyIdx + 1]) {
      targetId = parts[verifyIdx + 1];
    } else {
      const params = new URLSearchParams(window.location.search);
      targetId = params.get('id') || params.get('cert_id') || params.get('cert') || '';
    }

    if (targetId) {
      setVerifySearchId(targetId);
      performVerification(targetId);
    }
  }, [performVerification]);

  const handleLinkedInPost = (e) => {
    e.preventDefault();
    if (!verifiedCert) return;

    const text = `I'm excited to share that I have successfully completed ${verifiedCert.event_title} from ${verifiedCert.organization_name}.\n\nThis credential recognizes my achievement as a ${verifiedCert.role} with a grade of ${verifiedCert.grade}.\n\nVerify my credential: ${verifiedCert.verification_url}\n\n#${(verifiedCert.event_category || '').replace(/[^a-zA-Z0-9]/g, '') || 'Achievement'} #Certification #Learning #${(verifiedCert.organization_name || '').replace(/[^a-zA-Z0-9]/g, '') || 'Success'}`;
    const shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(verifiedCert.verification_url)}`;
    window.open(shareUrl, '_blank', 'noopener,noreferrer');

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      }).catch(() => {});
    }
  };

  const handleVerifyCertificate = async (e) => {
    e.preventDefault();
    performVerification(verifySearchId);
  };

  const getLinkedInUrl = () => {
    if (!verifiedCert) return '#';
    const baseUrl = 'https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME';
    const name = encodeURIComponent(verifiedCert.event_title || '');
    const org = encodeURIComponent(verifiedCert.organization_name || '');
    const certId = encodeURIComponent(verifiedCert.cert_id || '');
    const certUrl = encodeURIComponent(verifiedCert.verification_url || '');
    const issueDate = new Date(verifiedCert.issue_date);
    const validDate = !Number.isNaN(issueDate.getTime());
    const year = validDate ? issueDate.getFullYear() : '';
    const month = validDate ? issueDate.getMonth() + 1 : '';
    return `${baseUrl}&name=${name}&organizationName=${org}${year ? `&issueYear=${year}&issueMonth=${month}` : ''}&certId=${certId}&certUrl=${certUrl}`;
  };

  const getTwitterUrl = () => {
    if (!verifiedCert) return '#';
    const text = encodeURIComponent(`I just earned the ${verifiedCert.event_title} certificate from ${verifiedCert.organization_name}!`);
    const certUrl = encodeURIComponent(verifiedCert.verification_url);
    return `https://twitter.com/intent/tweet?text=${text}&url=${certUrl}`;
  };

  return (
    <div data-testid="verify-portal-view" className="space-y-6 sm:space-y-8 max-w-3xl mx-auto">
      <div className="bg-white p-5 sm:p-8 rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 text-center">
        <div className="inline-flex p-3 sm:p-4 bg-emerald-50 text-emerald-600 rounded-2xl mb-4">
          <ShieldCheck className="w-8 h-8 sm:w-10 sm:h-10" />
        </div>
        <h3 className="text-xl sm:text-2xl font-bold font-serif text-slate-900">Official Certificate Verification Portal</h3>
        <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-lg mx-auto">
          Employers, academic institutions, and organizations can instantly verify the authenticity of any college certificate issued on our platform.
        </p>

        <form onSubmit={handleVerifyCertificate} className="mt-6 flex flex-col sm:flex-row gap-3 max-w-lg mx-auto">
          <input 
            data-testid="verify-input-id"
            type="text" 
            value={verifySearchId}
            onChange={e => setVerifySearchId(e.target.value)}
            placeholder="Enter Certificate ID (e.g. CERT-2025-XXXX)" 
            className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-brand-600 shadow-sm"
          />
          <button 
            data-testid="verify-submit-btn"
            type="submit" 
            disabled={loading}
            className="w-full sm:w-auto px-6 py-3 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 transition shadow disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
            <span>{loading ? 'Verifying…' : 'Verify Now'}</span>
          </button>
        </form>

        {verifyError && (
          <div data-testid="verify-error" className="mt-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center justify-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
            <span>{verifyError}</span>
          </div>
        )}
      </div>

      {verifiedCert && (
        <div data-testid="verify-success-card" className={`bg-white p-5 sm:p-8 rounded-2xl sm:rounded-3xl shadow-lg border-2 relative overflow-hidden ${revoked ? 'border-rose-500' : 'border-emerald-500'}`}>
          <div className="flex justify-center sm:justify-end -mx-5 -mt-5 mb-5 sm:mx-0 sm:mt-0 sm:mb-0">
            <div className={`w-full sm:w-auto justify-center sm:absolute sm:top-0 sm:right-0 text-white text-xs font-bold uppercase tracking-wider px-5 sm:px-6 py-2 sm:rounded-bl-2xl flex items-center gap-1.5 ${revoked ? 'bg-rose-600' : 'bg-emerald-500'}`}>
              {revoked ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />} {revoked ? 'Revoked' : 'Authentic & Verified'}
            </div>
          </div>
          
          <div className="flex flex-col md:flex-row gap-5 sm:gap-6 items-center text-center md:text-left border-b border-slate-100 pb-6">
            {verifiedCert.qr_code_b64 && (
              <div className="bg-slate-100 p-3 rounded-2xl border border-slate-200 shrink-0">
                <img src={`data:image/png;base64,${verifiedCert.qr_code_b64}`} alt="QR Code" className="w-28 h-28 sm:w-32 sm:h-32 object-contain" />
              </div>
            )}
            <div className="min-w-0 max-w-full">
              <span className="inline-block text-xs font-mono bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-md break-all">{verifiedCert.cert_id}</span>
              <h4 className="text-xl sm:text-2xl font-bold font-serif text-slate-900 mt-2 break-words">{verifiedCert.recipient_name}</h4>
              <p className="text-xs text-slate-400 mt-1">Issued Date: {verifiedCert.issue_date}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase">Event Details</p>
              <p className="font-bold text-slate-800 mt-1">{verifiedCert.event_title}</p>
              <p className="text-xs text-slate-600 mt-0.5">Category: {verifiedCert.event_category}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase">Role & Achievement</p>
              <p className="font-bold text-brand-600 mt-1">{verifiedCert.role}</p>
              <p className="text-xs text-slate-600 mt-0.5">{verifiedCert.grade}</p>
            </div>
            
            <div className="md:col-span-2 bg-slate-50 p-4 rounded-xl border border-slate-100">
              <p className="text-xs font-semibold text-slate-400 uppercase">Complete Details & Description</p>
              <p className="text-sm text-slate-700 mt-1 leading-relaxed">{verifiedCert.event_description}</p>
            </div>
            
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase">Authorized Signatory</p>
              <p className="font-bold text-slate-800 mt-1">{verifiedCert.organization_name}</p>
              <p className="text-xs text-slate-600 mt-0.5">
                {verifiedCert.issuer_name}{verifiedCert.issuer_title ? ` - ${verifiedCert.issuer_title}` : ''}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase">Status</p>
              <p className={`font-bold mt-1 flex items-center gap-1 ${revoked ? 'text-rose-600' : 'text-emerald-600'}`}>
                {revoked ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />} {verifiedCert.status} {revoked ? '(No longer valid)' : '(Valid Digital Record)'}
              </p>
            </div>
          </div>

          {!revoked && <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              onClick={() => {
                import('../services/api').then(module => {
                  module.downloadCertificatePdf(verifiedCert.cert_id);
                });
              }}
              className="py-3 bg-brand-600 text-white font-semibold rounded-xl text-center hover:bg-brand-700 transition flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" /> Download PDF
            </button>
            <button
              onClick={handleLinkedInPost}
              className="py-3 bg-[#0077b5] text-white font-semibold rounded-xl text-center hover:bg-[#006396] transition flex items-center justify-center gap-2 relative overflow-hidden"
            >
              <Linkedin className="w-5 h-5" /> {copied ? 'Post Text Copied!' : 'Share Post (LinkedIn)'}
            </button>
            <a
              href={getLinkedInUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="py-3 bg-slate-100 border border-slate-200 text-slate-700 font-semibold rounded-xl text-center hover:bg-slate-200 transition flex items-center justify-center gap-2"
            >
              <Linkedin className="w-5 h-5 text-[#0077b5]" /> Add to Profile
            </a>
            <a
              href={getTwitterUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="py-3 bg-[#1DA1F2] text-white font-semibold rounded-xl text-center hover:bg-[#1a91da] transition flex items-center justify-center gap-2"
            >
              <Twitter className="w-5 h-5" /> Share Tweet
            </a>
          </div>}
        </div>
      )}
    </div>
  );
}
