import React, { useState, useEffect, useRef } from 'react';
import { X, Mail, Building2, Check, Copy, ArrowUpRight, AlertTriangle } from 'lucide-react';
import { SALES_EMAIL } from '../../data/pricingPlans';

export default function ContactSalesModal({ isOpen, onClose, currency = 'USD', billing = 'annual' }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [volume, setVolume] = useState('15,000 – 50,000 / year');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [copied, setCopied] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    setError('');
    setSubmitted(false);
    setCopied(false);
    const frame = window.requestAnimationFrame(() => nameRef.current?.focus());
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const buildMailto = () => {
    const subject = `CampusCert Pro Enterprise Inquiry — ${organization.trim() || 'New Organization'}`;
    const body = [
      `Name: ${name.trim()}`,
      `Work Email: ${email.trim()}`,
      `Organization: ${organization.trim()}`,
      `Estimated Volume: ${volume}`,
      `Preferred Currency / Cycle: ${currency} (${billing})`,
      notes.trim() ? `\nRequirements:\n${notes.trim()}` : ''
    ].filter(Boolean).join('\n');
    return `mailto:${SALES_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanOrg = organization.trim();

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid work email address.');
      return;
    }
    if (cleanOrg.length < 2) {
      setError('Please enter your university or organization name.');
      return;
    }

    setError('');
    setSubmitted(true);
    try {
      window.location.href = buildMailto();
    } catch (_err) {
      // Fallback UI inside modal shows the copyable email and direct mailto link.
    }
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SALES_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch (_err) {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-sales-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-slate-900 border border-white/15 shadow-2xl p-6 sm:p-8 text-slate-100 max-h-[92dvh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sales inquiry dialog"
          className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5 pr-8">
          <div className="p-2.5 rounded-2xl bg-brand-600/20 border border-brand-500/30 text-brand-400 shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <h3 id="contact-sales-title" className="text-xl sm:text-2xl font-bold font-serif text-white">
              Talk to Enterprise Sales
            </h3>
            <p className="text-xs sm:text-sm text-slate-400">
              Custom volume, SSO readiness, PO/GST invoicing & dedicated onboarding.
            </p>
          </div>
        </div>

        {submitted ? (
          <div data-testid="sales-modal-success" className="space-y-5 py-2">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-sm space-y-1.5">
              <p className="font-semibold flex items-center gap-2 text-emerald-300">
                <Check className="w-4 h-4 shrink-0" /> Inquiry draft prepared in your email app
              </p>
              <p className="text-emerald-200/80">
                If your email client did not open automatically, click the button below or email{' '}
                <span className="font-mono font-semibold text-white">{SALES_EMAIL}</span> directly.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <a
                href={buildMailto()}
                className="flex-1 py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
              >
                <Mail className="w-4 h-4" /> Open Email Client <ArrowUpRight className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy Email'}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 text-sm text-slate-400 hover:text-white transition"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Full Name *</span>
                <input
                  ref={nameRef}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dr. Ananya Sharma"
                  data-testid="sales-name"
                  className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Work Email *</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ananya@university.edu"
                  data-testid="sales-email"
                  className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30"
                />
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Organization *</span>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="National Institute of Tech"
                  data-testid="sales-org"
                  className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Est. Certificates</span>
                <select
                  value={volume}
                  onChange={(e) => setVolume(e.target.value)}
                  className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-white/15 text-sm text-white focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30"
                >
                  <option value="15,000 – 50,000 / year">15,000 – 50,000 / year</option>
                  <option value="50,000 – 250,000 / year">50,000 – 250,000 / year</option>
                  <option value="250,000+ / year">250,000+ / year</option>
                </select>
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Requirements (Optional)</span>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tell us about departments, custom verification domain, SSO, or upcoming convocation dates..."
                className="mt-1.5 w-full px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 resize-none"
              />
            </label>

            {error && (
              <div role="alert" data-testid="sales-error" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              data-testid="sales-submit"
              className="w-full py-3.5 px-5 rounded-xl bg-white text-slate-900 hover:bg-slate-200 font-bold text-sm flex items-center justify-center gap-2 transition shadow-lg"
            >
              <Mail className="w-4 h-4" /> Prepare Sales Inquiry
            </button>

            <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs text-slate-400">
              <span>Or email directly: <span className="font-mono text-slate-200">{SALES_EMAIL}</span></span>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="text-brand-400 hover:text-brand-300 font-semibold flex items-center gap-1 transition"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
