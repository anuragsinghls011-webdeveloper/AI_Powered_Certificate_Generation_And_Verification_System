import React, { useState, useEffect } from 'react';
import { Award, ShieldCheck, KeyRound, ArrowRight, Zap, CheckCircle2, Menu, X } from 'lucide-react';
import PricingSection from '../components/pricing/PricingSection';
import PublicLandingFooter from '../components/pricing/PublicLandingFooter';

export default function LandingPage({ onLogin, onRegister, onVerify, onPricing }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (hash) {
      window.requestAnimationFrame(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, []);

  const scrollToSection = (sectionId) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="relative bg-slate-950 font-sans text-slate-100 pb-0 flex flex-col">

      {/* Navbar fixed */}
      <nav className="fixed top-0 left-0 right-0 z-50 px-4 py-3 md:px-8 md:py-4 bg-slate-950/85 backdrop-blur-md border-b border-white/10 transition-all">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="p-1.5 sm:p-2 rounded-xl bg-brand-600 text-white shadow-lg shadow-brand-600/30 shrink-0">
              <Award className="w-5 h-5 md:w-6 md:h-6" />
            </div>
            <span className="text-base sm:text-lg md:text-xl font-bold font-serif text-white truncate">CampusCert Pro</span>
          </div>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-2 lg:gap-4 shrink-0">
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="px-3 py-2 text-sm font-medium text-slate-300 hover:text-white transition whitespace-nowrap"
            >
              Features
            </button>
            <button
              type="button"
              data-testid="landing-nav-pricing"
              onClick={() => scrollToSection('pricing')}
              className="px-3 py-2 text-sm font-medium text-slate-300 hover:text-white transition whitespace-nowrap"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={onVerify}
              aria-label="Verify Certificate"
              className="px-3 py-2 text-sm font-semibold text-emerald-400 hover:text-emerald-300 transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" /> <span>Verify</span>
            </button>
            <button
              type="button"
              onClick={onLogin}
              className="px-3 py-2 text-sm font-semibold text-slate-300 hover:text-white transition whitespace-nowrap"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onRegister()}
              className="px-4 py-2 text-sm font-bold bg-white text-slate-900 rounded-lg hover:bg-slate-200 transition shadow-md hover:shadow-lg whitespace-nowrap"
            >
              Get Started
            </button>
          </div>

          {/* Mobile Controls */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => scrollToSection('pricing')}
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:text-white transition whitespace-nowrap"
            >
              Pricing
            </button>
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

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden mt-3 pt-3 border-t border-white/10 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => { setMobileMenuOpen(false); if (onPricing) onPricing(); else scrollToSection('pricing'); }}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5"
            >
              Pricing &amp; Plan Comparison
            </button>
            <button
              type="button"
              onClick={() => { setMobileMenuOpen(false); onVerify(); }}
              className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-emerald-400 hover:bg-white/5 flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" /> Verify Certificate
            </button>
            <div className="pt-2 mt-1 border-t border-white/10 flex gap-2">
              <button
                type="button"
                onClick={() => { setMobileMenuOpen(false); onLogin(); }}
                className="flex-1 py-2.5 text-sm font-semibold text-white bg-white/10 rounded-lg border border-white/10"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setMobileMenuOpen(false); onRegister(); }}
                className="flex-1 py-2.5 text-sm font-bold bg-white text-slate-900 rounded-lg"
              >
                Get Started
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* Dynamic Background */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[-20%] left-[-10%] w-[50vw] h-[50vw] bg-brand-600/20 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40vw] h-[40vw] bg-indigo-600/20 rounded-full blur-[120px]" />
      </div>

      {/* 1. Hero Section */}
      <div className="relative min-h-[100dvh] flex flex-col items-center justify-center px-4 pt-24 pb-12 sm:pt-28 overflow-hidden" style={{ perspective: '1200px' }}>
        <div className="relative z-10 grid lg:grid-cols-2 gap-10 lg:gap-12 items-center max-w-7xl mx-auto w-full px-1 sm:px-4 lg:px-8">
          <div className="flex flex-col items-center lg:items-start text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-white/5 border border-white/10 backdrop-blur-md mb-6 sm:mb-8 max-w-full">
              <Zap className="w-4 h-4 text-brand-400 shrink-0" />
              <span className="text-xs md:text-sm font-medium text-slate-300">The new standard in credential management</span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-6xl lg:text-7xl font-bold font-serif leading-tight mb-5 sm:mb-6 bg-clip-text text-transparent bg-gradient-to-br from-white via-slate-200 to-slate-500">
              Issue secure certificates <br className="hidden lg:block"/> at the speed of light.
            </h1>

            <p className="text-sm sm:text-base md:text-xl text-slate-400 max-w-lg mb-8 sm:mb-10">
              CampusCert Pro automates bulk generation, protects sensitive data with AES-256 encryption and tamper-proof QR verification, and handles multi-role workflows flawlessly.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 w-full sm:w-auto">
              <button onClick={() => onRegister()} className="w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 bg-brand-600 text-white rounded-xl font-bold text-base sm:text-lg hover:bg-brand-700 transition flex items-center justify-center gap-2 shadow-lg shadow-brand-600/25">
                Start Building <ArrowRight className="w-5 h-5" />
              </button>
              <button onClick={onLogin} className="w-full sm:w-auto px-6 sm:px-8 py-3.5 sm:py-4 bg-white/5 text-white border border-white/10 rounded-xl font-bold text-base sm:text-lg hover:bg-white/10 transition backdrop-blur-sm">
                Sign In to Workspace
              </button>
            </div>
          </div>

          {/* 3D Animated Certificate Mockup */}
          <div className="certificate-mockup hidden lg:flex relative w-full aspect-[1.414/1] bg-white rounded-xl shadow-[0_0_80px_rgba(79,70,229,0.3)] overflow-hidden p-6">
            {/* Colorful gradient border wrapper */}
            <div className="absolute inset-0 m-4 rounded-xl p-[6px] bg-gradient-to-br from-brand-600 via-pink-500 to-amber-400 pointer-events-none shadow-lg">
              {/* Inner paper texture/gradient */}
              <div className="w-full h-full bg-gradient-to-b from-amber-50 via-white to-brand-50 rounded-lg" />
            </div>

            {/* Inner subtle border */}
            <div className="absolute inset-0 m-8 rounded-lg border-[2px] border-brand-900/10 pointer-events-none" />

            {/* Certificate content */}
            <div className="w-full h-full flex flex-col items-center justify-center text-center relative z-10 px-8 py-6">
              <Award className="w-16 h-16 text-amber-500 mb-4 drop-shadow-md" />
              <h2 className="text-3xl font-serif font-bold text-slate-800 mb-2">Certificate of Excellence</h2>
              <p className="text-sm text-brand-600 mb-8 uppercase tracking-widest font-bold">This certifies that</p>
              <h3 className="text-4xl font-serif text-transparent bg-clip-text bg-gradient-to-r from-brand-700 to-pink-600 mb-8 italic border-b border-brand-200 pb-2 px-12 drop-shadow-sm">Recieptent Name</h3>
              <p className="text-sm text-slate-700 max-w-sm mb-12 font-medium">Has successfully completed the advanced training program with outstanding performance and dedication.</p>

              <div className="flex justify-between w-full px-8 mt-auto">
                <div className="flex flex-col items-center">
                  <div className="w-32 h-px bg-brand-300 mb-2" />
                  <span className="text-[10px] font-bold text-brand-700 uppercase tracking-wider">Issue Date</span>
                </div>
                <div className="w-14 h-14 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 flex items-center justify-center shadow-md">
                  <ShieldCheck className="w-7 h-7 text-white" />
                </div>
                <div className="flex flex-col items-center">
                  <div className="w-32 h-px bg-brand-300 mb-2" />
                  <span className="text-[10px] font-bold text-brand-700 uppercase tracking-wider">Director Signature</span>
                </div>
              </div>
            </div>
            {/* Glass reflection overlay */}
            <div className="absolute inset-0 bg-gradient-to-tr from-white/0 via-white/50 to-white/0 pointer-events-none rounded-xl" />
          </div>
        </div>
      </div>

      {/* 2. Features Section */}
      <section id="features" className="relative z-10 flex items-center justify-center px-4 py-14 sm:py-20 lg:py-28 scroll-mt-20" style={{ perspective: '1200px' }}>
        <div className="grid md:grid-cols-3 gap-5 md:gap-8 max-w-6xl mx-auto w-full">
          {[
            { icon: Zap, title: "Lightning Fast Bulk", desc: "Generate thousands of personalized PDFs in seconds using smart tags and drag-and-drop CSV data mapping." },
            { icon: ShieldCheck, title: "Tamper-Proof Verification", desc: "Every certificate contains a unique cryptographic signature and scannable QR code for instant global verification." },
            { icon: KeyRound, title: "Enterprise RBAC", desc: "Invite team members with granular roles (Viewer, Editor, Admin) and manage multiple organization workspaces." }
          ].map((feat, i) => (
            <div key={i} className="group relative p-6 sm:p-8 rounded-2xl sm:rounded-3xl bg-slate-900/50 border border-white/10 backdrop-blur-xl hover:bg-slate-800/80 transition duration-500 overflow-hidden shadow-2xl">
              <div className="absolute inset-0 bg-gradient-to-br from-brand-500/10 to-transparent opacity-0 group-hover:opacity-100 transition duration-500" />
              <div className="relative z-10">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 flex items-center justify-center mb-5 sm:mb-6 shadow-lg shadow-brand-900/50">
                  <feat.icon className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
                </div>
                <h3 className="text-xl md:text-2xl font-bold font-serif text-white mb-2.5 sm:mb-3">{feat.title}</h3>
                <p className="text-sm md:text-base text-slate-400 leading-relaxed">{feat.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Public Pricing Section */}
      <PricingSection
        id="pricing"
        onSelectPlan={(planId, billing, currency) => onRegister(planId, billing, currency)}
        onViewFullPricing={onPricing}
      />

      {/* 4. CTA Section */}
      <div className="relative z-10 flex items-center justify-center px-4 py-12 sm:py-20 pb-20 sm:pb-28">
        <div className="max-w-4xl mx-auto w-full p-6 sm:p-10 md:p-20 rounded-3xl md:rounded-[3rem] bg-gradient-to-br from-brand-900 via-brand-800 to-indigo-900 text-center relative overflow-hidden border border-white/10 shadow-2xl shadow-brand-900/40">
          <div className="absolute -top-24 -right-24 opacity-10">
            <Award className="w-72 h-72 md:w-96 md:h-96" />
          </div>
          <div className="relative z-10">
            <h2 className="text-2xl sm:text-3xl md:text-5xl font-bold font-serif text-white mb-4 sm:mb-6">Ready to upgrade your credentials?</h2>
            <p className="text-sm sm:text-lg md:text-xl text-slate-300 mb-8 sm:mb-10 max-w-2xl mx-auto">Join thousands of organizations issuing secure, stunning certificates with CampusCert Pro.</p>
            <button onClick={() => onRegister()} className="w-full sm:w-auto px-6 sm:px-10 py-4 sm:py-5 bg-white text-brand-900 rounded-2xl font-bold text-base sm:text-lg md:text-xl hover:bg-slate-100 transition shadow-xl inline-flex items-center justify-center gap-2 sm:gap-3 hover:scale-105 active:scale-95 duration-200">
              Create your free account <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
            </button>
            <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-6 text-xs sm:text-sm text-brand-100">
              <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4"/> No credit card required</span>
              <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4"/> Setup in 2 minutes</span>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Shared Public Footer */}
      <PublicLandingFooter
        onNavigatePricing={onPricing}
        onNavigateVerify={onVerify}
      />
    </div>
  );
}
