import React, { useState } from 'react';
import { Check, ArrowRight, Sparkles, ShieldCheck, Building2, CheckCircle2 } from 'lucide-react';
import { PRICING_PLANS, ENTERPRISE_PLAN, formatMoney } from '../../data/pricingPlans';
import ContactSalesModal from './ContactSalesModal';

export default function PricingSection({
  id = 'pricing',
  billing: controlledBilling,
  onBillingChange,
  currency: controlledCurrency,
  onCurrencyChange,
  onSelectPlan,
  onViewFullPricing,
  showSectionHeading = true,
  isAuthenticated = false
}) {
  const [internalBilling, setInternalBilling] = useState('annual');
  const [internalCurrency, setInternalCurrency] = useState('USD');
  const [salesOpen, setSalesOpen] = useState(false);

  const billing = controlledBilling ?? internalBilling;
  const setBilling = onBillingChange ?? setInternalBilling;
  const currency = controlledCurrency ?? internalCurrency;
  const setCurrency = onCurrencyChange ?? setInternalCurrency;

  const handlePlanClick = (planId) => {
    if (onSelectPlan) {
      onSelectPlan(planId, billing, currency);
    }
  };

  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className={`relative z-10 px-4 sm:px-6 lg:px-8 scroll-mt-24 ${showSectionHeading ? 'py-16 sm:py-24 lg:py-28' : 'py-6 sm:py-10'}`}
    >
      <div className="max-w-7xl mx-auto w-full">
        {/* Section Heading (Landing page mode) */}
        {showSectionHeading && (
          <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-md mb-5">
              <Sparkles className="w-4 h-4 text-brand-400 shrink-0" />
              <span className="text-xs sm:text-sm font-medium text-slate-300">Transparent, predictable pricing</span>
            </div>
            <h2
              id={`${id}-heading`}
              className="text-3xl sm:text-4xl md:text-5xl font-bold font-serif leading-tight bg-clip-text text-transparent bg-gradient-to-br from-white via-slate-200 to-slate-400 mb-4"
            >
              Plans that scale with every cohort
            </h2>
            <p className="text-sm sm:text-base md:text-lg text-slate-400 max-w-2xl mx-auto">
              Start free with unlimited public QR verification, then upgrade as your events, teams, and AI design workflows grow.
            </p>
          </div>
        )}
        {!showSectionHeading && (
          <h2 id={`${id}-heading`} className="sr-only">
            Pricing plans
          </h2>
        )}

        {/* Controls Bar: Billing Cycle + Currency Switcher */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-10 sm:mb-12">
          {/* Billing Segmented Toggle */}
          <div
            role="group"
            aria-label="Billing interval"
            className="inline-flex items-center p-1 rounded-2xl bg-slate-900/90 border border-white/10 shadow-lg backdrop-blur-md"
          >
            <button
              type="button"
              data-testid="billing-monthly"
              aria-pressed={billing === 'monthly'}
              onClick={() => setBilling('monthly')}
              className={`px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
                billing === 'monthly'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              data-testid="billing-annual"
              aria-pressed={billing === 'annual'}
              onClick={() => setBilling('annual')}
              className={`px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition flex items-center gap-2 whitespace-nowrap ${
                billing === 'annual'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <span>Annual</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  billing === 'annual'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                Save 20%
              </span>
            </button>
          </div>

          {/* Currency Switcher */}
          <div
            role="group"
            aria-label="Display currency"
            className="inline-flex items-center p-1 rounded-2xl bg-slate-900/90 border border-white/10 shadow-lg backdrop-blur-md"
          >
            {['USD', 'INR'].map((code) => (
              <button
                key={code}
                type="button"
                data-testid={`currency-${code.toLowerCase()}`}
                aria-pressed={currency === code}
                onClick={() => setCurrency(code)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
                  currency === code
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {code === 'USD' ? '$ USD' : '₹ INR'}
              </button>
            ))}
          </div>
        </div>

        {/* 3 Self-Serve Plan Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-7 items-stretch max-w-6xl mx-auto">
          {PRICING_PLANS.map((plan) => {
            const monthlyPrice = plan.price[currency].monthly;
            const activePrice = plan.price[currency][billing];
            const annualTotal = activePrice * 12;
            const annualSavings = (monthlyPrice - plan.price[currency].annual) * 12;
            const isFree = activePrice === 0;

            return (
              <article
                key={plan.id}
                data-testid={`pricing-card-${plan.id}`}
                className={`relative flex flex-col rounded-3xl p-6 sm:p-8 backdrop-blur-xl transition duration-300 ${
                  plan.highlighted
                    ? 'bg-gradient-to-b from-brand-900/70 via-slate-900/95 to-slate-900/95 border-2 border-brand-500/80 shadow-[0_0_50px_rgba(37,99,235,0.22)] lg:-translate-y-2'
                    : 'bg-slate-900/60 border border-white/10 hover:border-white/20 shadow-2xl'
                }`}
              >
                {/* Floating Badge */}
                {plan.badge && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider shadow-lg whitespace-nowrap ${
                        plan.highlighted
                          ? 'bg-brand-600 text-white shadow-brand-600/40'
                          : 'bg-slate-800 text-slate-200 border border-white/15'
                      }`}
                    >
                      {plan.highlighted && <Sparkles className="w-3 h-3" />}
                      {plan.badge}
                    </span>
                  </div>
                )}

                {/* Plan Title & Tagline */}
                <div className="mb-6">
                  <h3 className="text-2xl font-bold font-serif text-white">{plan.name}</h3>
                  <p className="text-sm text-slate-400 mt-1.5 min-h-[2.5rem]">{plan.tagline}</p>
                </div>

                {/* Price Block */}
                <div className="mb-6 pb-6 border-b border-white/10">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span
                      data-testid={`price-amount-${plan.id}`}
                      className="text-4xl sm:text-5xl font-bold text-white tracking-tight tabular-nums"
                    >
                      {formatMoney(activePrice, currency)}
                    </span>
                    <span className="text-sm text-slate-400 font-medium">/ month</span>
                    {!isFree && billing === 'annual' && (
                      <span className="text-sm text-slate-500 line-through tabular-nums">
                        {formatMoney(monthlyPrice, currency)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm mt-2 min-h-[1.25rem]">
                    {isFree ? (
                      <span className="text-emerald-400 font-medium">Free forever · No card required</span>
                    ) : billing === 'annual' ? (
                      <span className="text-slate-300">
                        Billed {formatMoney(annualTotal, currency)}/yr{' '}
                        <span className="text-emerald-400 font-semibold">
                          (Save {formatMoney(annualSavings, currency)})
                        </span>
                      </span>
                    ) : (
                      <span className="text-slate-400">Billed monthly · Switch to annual to save 20%</span>
                    )}
                  </p>
                </div>

                {/* Quotas Grid */}
                <div className="grid grid-cols-2 gap-2.5 mb-6">
                  {plan.quotas.map((q) => (
                    <div
                      key={q.label}
                      className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-3 py-2.5"
                    >
                      <p className="text-base font-bold text-white tabular-nums leading-tight">{q.value}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-tight">{q.label}</p>
                    </div>
                  ))}
                </div>

                {/* CTA Button */}
                <button
                  type="button"
                  data-testid={`pricing-cta-${plan.id}`}
                  onClick={() => handlePlanClick(plan.id)}
                  className={`w-full py-3.5 px-5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition duration-200 mb-6 ${
                    plan.highlighted
                      ? 'bg-brand-600 hover:bg-brand-500 text-white shadow-lg shadow-brand-600/30 hover:scale-[1.01] active:scale-[0.99]'
                      : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
                  }`}
                >
                  <span>{isAuthenticated ? 'Go to Workspace' : plan.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                {/* Feature Checklist */}
                <div className="flex-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-3.5">
                    {plan.featuresHeader}
                  </p>
                  <ul className="space-y-3">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-sm text-slate-300">
                        <span
                          className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                            plan.highlighted
                              ? 'bg-brand-500/20 text-brand-400'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          <Check className="w-3 h-3" strokeWidth={2.75} />
                        </span>
                        <span className="leading-snug">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>

        {/* Enterprise Horizontal Banner */}
        <div
          data-testid="pricing-card-enterprise"
          className="mt-7 max-w-6xl mx-auto rounded-3xl p-6 sm:p-8 lg:p-10 bg-gradient-to-br from-slate-900/90 via-slate-900/75 to-indigo-950/70 border border-white/15 shadow-2xl backdrop-blur-xl"
        >
          <div className="grid lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            <div className="lg:col-span-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 text-xs font-semibold mb-4">
                <Building2 className="w-3.5 h-3.5" /> {ENTERPRISE_PLAN.badge}
              </div>
              <h3 className="text-2xl sm:text-3xl font-bold font-serif text-white mb-2">
                {ENTERPRISE_PLAN.name}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed mb-5">
                {ENTERPRISE_PLAN.tagline}
              </p>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl sm:text-4xl font-bold text-white tracking-tight">Custom</span>
                <span className="text-sm text-slate-400">annual contract</span>
              </div>
              <p className="text-xs text-slate-400">Volume discounts available for accredited universities & multi-campus networks.</p>
            </div>

            <div className="lg:col-span-5">
              <ul className="grid sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                {ENTERPRISE_PLAN.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-slate-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-2 flex flex-col gap-3">
              <button
                type="button"
                data-testid="pricing-cta-enterprise"
                onClick={() => setSalesOpen(true)}
                className="w-full py-3.5 px-5 rounded-xl bg-white text-slate-900 hover:bg-slate-200 font-bold text-sm transition flex items-center justify-center gap-2 shadow-lg whitespace-nowrap"
              >
                Contact Sales
              </button>
              <p className="text-[11px] text-center text-slate-400">
                Typical response within 1 business day
              </p>
            </div>
          </div>
        </div>

        {/* Transparency Note + Optional Full Comparison Link */}
        <div className="mt-8 sm:mt-10 max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 text-xs sm:text-sm text-slate-400">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              Public QR verification is always free
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-brand-400 shrink-0" />
              No credit card required to start
            </span>
          </div>

          {onViewFullPricing && (
            <button
              type="button"
              data-testid="view-full-pricing-btn"
              onClick={() => onViewFullPricing()}
              className="text-sm font-semibold text-brand-400 hover:text-brand-300 transition inline-flex items-center gap-1.5 group whitespace-nowrap"
            >
              Compare all features &amp; FAQs
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          )}
        </div>
      </div>

      <ContactSalesModal
        isOpen={salesOpen}
        onClose={() => setSalesOpen(false)}
        currency={currency}
        billing={billing}
      />
    </section>
  );
}
