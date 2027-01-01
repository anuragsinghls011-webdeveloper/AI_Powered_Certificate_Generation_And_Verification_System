import React, { useState, useEffect } from 'react';
import {
  Award,
  ShieldCheck,
  Check,
  Minus,
  ChevronDown,
  ArrowRight,
  ArrowLeft,
  Lock,
  KeyRound,
  FileSpreadsheet,
  Menu,
  X,
  Sparkles,
  QrCode
} from 'lucide-react';
import PricingSection from '../components/pricing/PricingSection';
import PublicLandingFooter from '../components/pricing/PublicLandingFooter';
import ContactSalesModal from '../components/pricing/ContactSalesModal';
import { COMPARISON_CATEGORIES, PRICING_FAQS } from '../data/pricingPlans';

const MOBILE_PLAN_TABS = [
  { id: 'starter', label: 'Starter' },
  { id: 'pro', label: 'Pro' },
  { id: 'institution', label: 'Institution' },
  { id: 'enterprise', label: 'Enterprise' }
];

function MatrixCellValue({ value, highlighted = false }) {
  if (value === true) {
    return (
      <span className="inline-flex items-center justify-center" title="Included">
        <span
          className={`w-6 h-6 rounded-full inline-flex items-center justify-center ${
            highlighted ? 'bg-brand-500/25 text-brand-300' : 'bg-emerald-500/15 text-emerald-400'
          }`}
        >
          <Check className="w-3.5 h-3.5" strokeWidth={3} />
        </span>
        <span className="sr-only">Included</span>
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="inline-flex items-center justify-center text-slate-600" title="Not included">
        <Minus className="w-4 h-4" />
        <span className="sr-only">Not included</span>
      </span>
    );
  }
  return (
    <span className={`text-xs sm:text-sm font-semibold tabular-nums ${highlighted ? 'text-white' : 'text-slate-200'}`}>
      {value}
    </span>
  );
}

export default function PricingPage({
  onBack,
  onLogin,
  onRegister,
  onVerify,
  isAuthenticated = false,
  onGoToDashboard
}) {
  const [billing, setBilling] = useState(() => {
    const param = new URLSearchParams(window.location.search).get('billing');
    return param === 'monthly' ? 'monthly' : 'annual';
  });
  const [currency, setCurrency] = useState(() => {
    const param = (new URLSearchParams(window.location.search).get('currency') || '').toUpperCase();
    return param === 'INR' ? 'INR' : 'USD';
  });
  const [activeMobilePlan, setActiveMobilePlan] = useState('pro');
  const [openFaq, setOpenFaq] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [salesOpen, setSalesOpen] = useState(false);

  // Scroll to hash anchor (#comparison or #faq) when arriving on /pricing#...
  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (hash) {
      const target = document.getElementById(hash);
      if (target) {
        window.requestAnimationFrame(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      }
    } else {
      window.scrollTo(0, 0);
    }
  }, []);

  const handlePlanSelect = (planId, selectedBilling, selectedCurrency) => {
    if (isAuthenticated && onGoToDashboard) {
      onGoToDashboard();
      return;
    }
    if (onRegister) {
      onRegister(planId, selectedBilling, selectedCurrency);
    }
  };

  const scrollToSection = (sectionId) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      data-testid="pricing-page"
      className="relative min-h-screen bg-slate-950 font-sans text-slate-100 flex flex-col overflow-x-clip"
    >
      {/* Dynamic Ambient Background */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[-15%] left-[-10%] w-[50vw] h-[50vw] bg-brand-600/20 rounded-full blur-[130px]" />
        <div className="absolute top-[35%] right-[-10%] w-[40vw] h-[40vw] bg-indigo-600/15 rounded-full blur-[130px]" />
        <div className="absolute bottom-[-10%] left-[25%] w-[35vw] h-[35vw] bg-emerald-600/10 rounded-full blur-[120px]" />
      </div>

      {/* Public Sticky Navbar */}
      <nav className="sticky top-0 z-40 px-4 py-3 md:px-8 md:py-4 bg-slate-950/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-2 sm:gap-3 text-left group min-w-0"
              aria-label={isAuthenticated ? 'Back to Dashboard' : 'CampusCert Pro Home'}
            >
              <div className="p-1.5 sm:p-2 rounded-xl bg-brand-600 text-white shadow-lg shadow-brand-600/30 shrink-0 group-hover:bg-brand-500 transition">
                <Award className="w-5 h-5" />
              </div>
              <span className="text-base sm:text-lg md:text-xl font-bold font-serif text-white truncate">
                CampusCert Pro
              </span>
            </button>
          </div>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-2 lg:gap-4 shrink-0">
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-2 text-sm font-medium text-slate-300 hover:text-white transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" /> {isAuthenticated ? 'Dashboard' : 'Home'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('comparison')}
              className="px-3 py-2 text-sm font-medium text-slate-300 hover:text-white transition whitespace-nowrap"
            >
              Compare
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq')}
              className="px-3 py-2 text-sm font-medium text-slate-300 hover:text-white transition whitespace-nowrap"
            >
              FAQ
            </button>
            <button
              type="button"
              onClick={onVerify}
              className="px-3 py-2 text-sm font-semibold text-emerald-400 hover:text-emerald-300 transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" /> Verify
            </button>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onGoToDashboard || onBack}
                className="px-4 py-2 text-sm font-bold bg-white text-slate-900 rounded-lg hover:bg-slate-200 transition shadow-md whitespace-nowrap"
              >
                Open Workspace
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onLogin}
                  className="px-3 py-2 text-sm font-semibold text-slate-300 hover:text-white transition whitespace-nowrap"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => handlePlanSelect('starter', billing, currency)}
                  className="px-4 py-2 text-sm font-bold bg-white text-slate-900 rounded-lg hover:bg-slate-200 transition shadow-md whitespace-nowrap"
                >
                  Get Started
                </button>
              </>
            )}
          </div>

          {/* Mobile Controls */}
          <div className="flex md:hidden items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onVerify}
              aria-label="Verify Certificate"
              className="p-2 rounded-lg text-emerald-400 hover:bg-white/5 transition"
            >
              <ShieldCheck className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="p-2 rounded-lg bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10 transition"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden mt-3 pt-3 border-t border-white/10 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => { setMobileMenuOpen(false); onBack(); }}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" /> {isAuthenticated ? 'Back to Dashboard' : 'Back to Home'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('comparison')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5"
            >
              Compare Features
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5"
            >
              Pricing FAQ
            </button>
            <div className="pt-2 mt-1 border-t border-white/10 flex gap-2">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => { setMobileMenuOpen(false); (onGoToDashboard || onBack)(); }}
                  className="w-full py-2.5 text-sm font-bold bg-white text-slate-900 rounded-lg"
                >
                  Open Workspace
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => { setMobileMenuOpen(false); onLogin(); }}
                    className="flex-1 py-2.5 text-sm font-semibold text-white bg-white/10 rounded-lg border border-white/10"
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMobileMenuOpen(false); handlePlanSelect('starter', billing, currency); }}
                    className="flex-1 py-2.5 text-sm font-bold bg-white text-slate-900 rounded-lg"
                  >
                    Get Started
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </nav>

      {/* Main Content */}
      <main className="relative z-10 flex-1">
        {/* Hero */}
        <header className="px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16 lg:pt-20 pb-4 text-center max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-md mb-6">
            <Sparkles className="w-4 h-4 text-brand-400 shrink-0" />
            <span className="text-xs sm:text-sm font-medium text-slate-300">Public Pricing · Simple &amp; Transparent</span>
          </div>
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold font-serif leading-tight bg-clip-text text-transparent bg-gradient-to-br from-white via-slate-200 to-slate-400 mb-5">
            Predictable pricing for every certificate you issue
          </h1>
          <p className="text-sm sm:text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Launch for free with tamper-proof QR verification. Upgrade when your campus or organization needs AI design tools, Smart Bulk Studio, automated emails, and admin reporting.
          </p>
        </header>

        {/* Pricing Cards & Enterprise Banner */}
        <PricingSection
          id="plans"
          billing={billing}
          onBillingChange={setBilling}
          currency={currency}
          onCurrencyChange={setCurrency}
          onSelectPlan={handlePlanSelect}
          showSectionHeading={false}
          isAuthenticated={isAuthenticated}
        />

        {/* Security & Architecture Trust Strip */}
        <section aria-label="Included security standards" className="px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {[
              { icon: QrCode, title: 'Free Public Verification', desc: 'Unlimited /verify lookups for students and employers on every tier.' },
              { icon: Lock, title: 'AES-256 & JWT Security', desc: 'Encrypted data protection with refresh token rotation & session revocation.' },
              { icon: KeyRound, title: 'Org-Scoped RBAC', desc: 'Strict workspace isolation with Admin, Editor & Viewer permissions.' },
              { icon: FileSpreadsheet, title: 'Formula-Safe Imports', desc: 'Sanitized CSV/XLSX parsing plus clean Excel & Unicode CSV exports.' }
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-2xl bg-slate-900/60 border border-white/10 p-5 backdrop-blur-md"
              >
                <div className="w-10 h-10 rounded-xl bg-brand-600/20 border border-brand-500/30 text-brand-400 flex items-center justify-center mb-3.5">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-white font-sans mb-1">{title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Feature Comparison Matrix */}
        <section id="comparison" aria-labelledby="comparison-heading" className="px-4 sm:px-6 lg:px-8 py-14 sm:py-20 scroll-mt-20">
          <div className="max-w-6xl mx-auto">
            <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
              <h2 id="comparison-heading" className="text-3xl sm:text-4xl font-bold font-serif text-white mb-3">
                Compare every feature
              </h2>
              <p className="text-sm sm:text-base text-slate-400">
                A complete breakdown of Design Studio, AI tools, Smart Bulk Studio, verification, and security controls.
              </p>
            </div>

            {/* Mobile Plan Selector Tabs */}
            <div className="md:hidden mb-5">
              <div
                role="tablist"
                aria-label="Select plan to compare"
                className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-900 border border-white/10"
              >
                {MOBILE_PLAN_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    data-testid={`compare-tab-${tab.id}`}
                    aria-selected={activeMobilePlan === tab.id}
                    onClick={() => setActiveMobilePlan(tab.id)}
                    className={`py-2 px-1 rounded-xl text-[11px] font-semibold transition truncate ${
                      activeMobilePlan === tab.id
                        ? 'bg-brand-600 text-white shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile Comparison Cards */}
            <div className="md:hidden space-y-5">
              {COMPARISON_CATEGORIES.map((group) => (
                <div key={group.category} className="rounded-2xl bg-slate-900/70 border border-white/10 overflow-hidden">
                  <div className="px-4 py-3 bg-white/[0.04] border-b border-white/10 text-xs font-bold uppercase tracking-wider text-brand-300">
                    {group.category}
                  </div>
                  <ul className="divide-y divide-white/[0.06]">
                    {group.rows.map((row) => (
                      <li key={row.name} className="flex items-center justify-between gap-3 px-4 py-3">
                        <span className="text-xs text-slate-300 leading-snug">{row.name}</span>
                        <span className="shrink-0">
                          <MatrixCellValue
                            value={row[activeMobilePlan]}
                            highlighted={activeMobilePlan === 'pro'}
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* Desktop Full Comparison Table */}
            <div className="hidden md:block rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b border-white/10 bg-slate-900/95 sticky top-0 z-10">
                    <th scope="col" className="py-5 px-6 text-xs font-semibold uppercase tracking-wider text-slate-400 w-[36%]">
                      Capability
                    </th>
                    <th scope="col" className="py-5 px-4 text-center text-sm font-bold text-white w-[16%]">
                      Starter
                    </th>
                    <th scope="col" className="py-5 px-4 text-center text-sm font-bold text-brand-300 bg-brand-600/10 border-x border-brand-500/20 w-[16%]">
                      <span className="inline-flex flex-col items-center gap-1">
                        <span>Pro</span>
                        <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand-600 text-white font-bold">
                          Popular
                        </span>
                      </span>
                    </th>
                    <th scope="col" className="py-5 px-4 text-center text-sm font-bold text-white w-[16%]">
                      Institution
                    </th>
                    <th scope="col" className="py-5 px-4 text-center text-sm font-bold text-white w-[16%]">
                      Enterprise
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_CATEGORIES.map((group) => (
                    <React.Fragment key={group.category}>
                      <tr className="bg-white/[0.03] border-y border-white/[0.08]">
                        <th
                          colSpan={5}
                          scope="colgroup"
                          className="py-3 px-6 text-xs font-bold uppercase tracking-wider text-brand-300"
                        >
                          {group.category}
                        </th>
                      </tr>
                      {group.rows.map((row) => (
                        <tr
                          key={row.name}
                          className="border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.025] transition-colors"
                        >
                          <th scope="row" className="py-3.5 px-6 text-sm font-normal text-slate-300">
                            {row.name}
                          </th>
                          <td className="py-3.5 px-4 text-center">
                            <MatrixCellValue value={row.starter} />
                          </td>
                          <td className="py-3.5 px-4 text-center bg-brand-600/[0.06] border-x border-brand-500/15">
                            <MatrixCellValue value={row.pro} highlighted />
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <MatrixCellValue value={row.institution} />
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <MatrixCellValue value={row.enterprise} />
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* FAQ Accordion */}
        <section id="faq" aria-labelledby="faq-heading" className="px-4 sm:px-6 lg:px-8 py-14 sm:py-20 scroll-mt-20">
          <div className="max-w-3xl mx-auto">
            <div className="text-center mb-10 sm:mb-12">
              <h2 id="faq-heading" className="text-3xl sm:text-4xl font-bold font-serif text-white mb-3">
                Frequently asked questions
              </h2>
              <p className="text-sm sm:text-base text-slate-400">
                Everything you need to know about plans, billing, verification, and security.
              </p>
            </div>

            <div className="space-y-3">
              {PRICING_FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                const panelId = `pricing-faq-panel-${idx}`;
                const btnId = `pricing-faq-btn-${idx}`;
                return (
                  <div
                    key={item.q}
                    className={`rounded-2xl border transition ${
                      isOpen
                        ? 'bg-slate-900/90 border-brand-500/40 shadow-lg'
                        : 'bg-slate-900/50 border-white/10 hover:border-white/20'
                    }`}
                  >
                    <button
                      id={btnId}
                      type="button"
                      data-testid={`faq-toggle-${idx}`}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      className="w-full px-5 sm:px-6 py-4 sm:py-5 text-left flex items-center justify-between gap-4"
                    >
                      <span className="text-sm sm:text-base font-semibold text-white leading-snug">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-5 h-5 text-slate-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-brand-400' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div
                        id={panelId}
                        role="region"
                        aria-labelledby={btnId}
                        className="px-5 sm:px-6 pb-5 pt-0 text-sm text-slate-400 leading-relaxed"
                      >
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="px-4 sm:px-6 lg:px-8 pt-6 pb-20 sm:pb-24">
          <div className="max-w-4xl mx-auto p-8 sm:p-12 md:p-16 rounded-3xl bg-gradient-to-br from-brand-900 via-brand-800 to-indigo-900 border border-white/10 shadow-2xl shadow-brand-900/40 text-center relative overflow-hidden">
            <div className="absolute -top-20 -right-20 opacity-10 pointer-events-none">
              <Award className="w-72 h-72" />
            </div>
            <div className="relative z-10">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold font-serif text-white mb-4">
                Start issuing verified credentials today
              </h2>
              <p className="text-sm sm:text-base md:text-lg text-slate-300 max-w-2xl mx-auto mb-8">
                Create your free Starter workspace in two minutes or talk to our team about campus-wide licensing.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => handlePlanSelect('starter', billing, currency)}
                  className="w-full sm:w-auto px-7 py-3.5 bg-white text-brand-900 rounded-xl font-bold text-sm sm:text-base hover:bg-slate-100 transition shadow-xl inline-flex items-center justify-center gap-2"
                >
                  {isAuthenticated ? 'Open Workspace' : 'Start Free Account'} <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSalesOpen(true)}
                  className="w-full sm:w-auto px-7 py-3.5 bg-white/10 text-white border border-white/20 rounded-xl font-bold text-sm sm:text-base hover:bg-white/15 transition"
                >
                  Contact Sales
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicLandingFooter
        onNavigateHome={(sectionId) => {
          onBack();
          if (sectionId) {
            window.setTimeout(() => {
              document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
            }, 80);
          }
        }}
        onNavigatePricing={(sectionId) => {
          if (sectionId) scrollToSection(sectionId);
          else window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onNavigateVerify={onVerify}
      />

      <ContactSalesModal
        isOpen={salesOpen}
        onClose={() => setSalesOpen(false)}
        currency={currency}
        billing={billing}
      />
    </div>
  );
}
