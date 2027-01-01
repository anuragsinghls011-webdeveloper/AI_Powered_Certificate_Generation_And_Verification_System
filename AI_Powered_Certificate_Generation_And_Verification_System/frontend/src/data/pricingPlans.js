// Single source of truth for CampusCert Pro public pricing tiers, comparison matrix, and FAQs.

export const SALES_EMAIL = 'sales@campuscert.pro';

export const ALLOWED_PLAN_IDS = ['starter', 'pro', 'institution'];
export const ALLOWED_BILLING_CYCLES = ['monthly', 'annual'];

export const CURRENCIES = {
  USD: { code: 'USD', symbol: '$', label: 'USD' },
  INR: { code: 'INR', symbol: '₹', label: 'INR' }
};

export function formatMoney(amount, currency = 'USD') {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0
  }).format(amount);
}

export function sanitizePlanSelection(planId, billing) {
  const safePlan = ALLOWED_PLAN_IDS.includes(planId) ? planId : null;
  const safeBilling = ALLOWED_BILLING_CYCLES.includes(billing) ? billing : 'annual';
  if (!safePlan) return null;
  const matched = PRICING_PLANS.find((p) => p.id === safePlan);
  if (!matched) return null;
  return {
    id: safePlan,
    name: matched.name,
    billing: safeBilling
  };
}

export const PRICING_PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'For student clubs, workshops, and teams trying CampusCert Pro.',
    badge: null,
    highlighted: false,
    ctaLabel: 'Start Free',
    ctaVariant: 'secondary',
    price: {
      USD: { monthly: 0, annual: 0 },
      INR: { monthly: 0, annual: 0 }
    },
    quotas: [
      { label: 'Certificates / mo', value: '100' },
      { label: 'Team members', value: '2' },
      { label: 'Organizations', value: '1' },
      { label: 'Saved templates', value: '3' }
    ],
    featuresHeader: 'Everything you need to launch:',
    features: [
      'Drag-and-drop Design Studio (9 dynamic fields)',
      'Custom background image upload & typography',
      'CSV / XLSX bulk upload with formula protection',
      'Unique CERT-ID & public QR verification portal',
      'Certificate revocation & LinkedIn / X sharing',
      'Dashboard analytics & PDF downloads'
    ]
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For colleges, bootcamps, and event organizers issuing at scale.',
    badge: 'Most Popular',
    highlighted: true,
    ctaLabel: 'Start Pro Workspace',
    ctaVariant: 'primary',
    price: {
      USD: { monthly: 25, annual: 20 },
      INR: { monthly: 1999, annual: 1599 }
    },
    quotas: [
      { label: 'Certificates / mo', value: '2,500' },
      { label: 'Team members', value: '10' },
      { label: 'Organizations', value: '3' },
      { label: 'Saved templates', value: 'Unlimited' }
    ],
    featuresHeader: 'Everything in Starter, plus:',
    features: [
      'AI Design Assistant & AI design variants',
      'Sketch-to-Template AI & AI background frames',
      'Smart Bulk Studio (auto mapping & saved mappings)',
      'Bulk ZIP download, row validation & error CSV',
      'Automated email dispatch & batch resend',
      'Event Reports (Excel XLSX & Unicode CSV export)',
      'Admin, Editor & Viewer RBAC roles'
    ]
  },
  {
    id: 'institution',
    name: 'Institution',
    tagline: 'For universities, training institutes, and multi-department teams.',
    badge: 'Best for Campuses',
    highlighted: false,
    ctaLabel: 'Get Institution Plan',
    ctaVariant: 'secondary',
    price: {
      USD: { monthly: 75, annual: 60 },
      INR: { monthly: 5999, annual: 4799 }
    },
    quotas: [
      { label: 'Certificates / mo', value: '15,000' },
      { label: 'Team members', value: '50' },
      { label: 'Organizations', value: '15' },
      { label: 'Saved templates', value: 'Unlimited' }
    ],
    featuresHeader: 'Everything in Pro, plus:',
    features: [
      'Priority BullMQ / Redis async batch processing',
      'Higher AI design & sketch generation quotas',
      'Automated admin report delivery on event completion',
      'Full organization audit logs & session revocation',
      'Dedicated multi-department workspace isolation',
      'Priority email support (next business day)',
      'Onboarding session for faculty coordinators'
    ]
  }
];

export const ENTERPRISE_PLAN = {
  id: 'enterprise',
  name: 'Enterprise',
  badge: 'Custom Deployment',
  tagline: 'Tailored volume, governance, and dedicated infrastructure for university networks, EdTech platforms, and national certification bodies.',
  highlights: [
    'Unlimited certificates, templates & organizations',
    'Custom worker concurrency for convocation spikes',
    'Custom domain verification & SSO / SAML readiness',
    'Dedicated account manager & uptime SLA',
    'Security review, DPA & custom invoicing (PO / GST)',
    'Custom API integration & migration assistance'
  ]
};

export const COMPARISON_CATEGORIES = [
  {
    category: 'Usage & Quotas',
    rows: [
      { name: 'Monthly certificates issued', starter: '100', pro: '2,500', institution: '15,000', enterprise: 'Unlimited' },
      { name: 'Public verification lookups', starter: 'Unlimited', pro: 'Unlimited', institution: 'Unlimited', enterprise: 'Unlimited' },
      { name: 'Organization workspaces', starter: '1', pro: '3', institution: '15', enterprise: 'Unlimited' },
      { name: 'Team seats', starter: '2', pro: '10', institution: '50', enterprise: 'Unlimited' },
      { name: 'Saved templates', starter: '3', pro: 'Unlimited', institution: 'Unlimited', enterprise: 'Unlimited' }
    ]
  },
  {
    category: 'Design Studio & AI',
    rows: [
      { name: 'Drag-and-drop canvas & 9 dynamic fields', starter: true, pro: true, institution: true, enterprise: true },
      { name: 'Custom backgrounds, fonts & live preview', starter: true, pro: true, institution: true, enterprise: true },
      { name: 'Undo / redo & duplicate elements', starter: true, pro: true, institution: true, enterprise: true },
      { name: 'Vector PDFKit export', starter: true, pro: true, institution: true, enterprise: true },
      { name: 'AI Design Assistant (prompt to layout)', starter: false, pro: true, institution: true, enterprise: true },
      { name: 'Sketch-to-Template AI', starter: false, pro: true, institution: true, enterprise: true },
      { name: 'AI Background & Frame Generator', starter: false, pro: true, institution: true, enterprise: true },
      { name: 'High-volume AI generation quota', starter: false, pro: false, institution: true, enterprise: 'Custom' }
    ]
  },
  {
    category: 'Smart Bulk Studio',
    rows: [
      { name: 'CSV / XLSX upload with formula sanitization', starter: true, pro: true, institution: true, enterprise: true },
      { name: 'Auto column mapping with confidence scores', starter: false, pro: true, institution: true, enterprise: true },
      { name: 'Saved column mappings & job history', starter: false, pro: true, institution: true, enterprise: true },
      { name: 'Row-level validation & error CSV export', starter: false, pro: true, institution: true, enterprise: true },
      { name: 'Sample PDF preview before batch run', starter: false, pro: true, institution: true, enterprise: true },
      { name: 'Bulk ZIP download & retry failed records', starter: false, pro: true, institution: true, enterprise: true },
      { name: 'Queue priority & concurrency', starter: 'Standard', pro: 'Fast', institution: 'Priority', enterprise: 'Dedicated' }
    ]
  },
  {
    category: 'Verification & Distribution',
    rows: [
      { name: 'Public QR verification portal (/verify)', starter: true, pro: true, institution: true, enterprise: true },
      { name: 'Instant certificate revocation & audit status', starter: true, pro: true, institution: true, enterprise: true },
      { name: 'One-click LinkedIn & X credential sharing', starter: true, pro: true, institution: true, enterprise: true },
      { name: 'Automated recipient email delivery & resend', starter: false, pro: true, institution: true, enterprise: true },
      { name: 'Custom branded verification domain', starter: false, pro: false, institution: false, enterprise: true }
    ]
  },
  {
    category: 'Reports, Security & Support',
    rows: [
      { name: 'Event Reports (Excel XLSX & Unicode CSV)', starter: false, pro: true, institution: true, enterprise: true },
      { name: 'Auto-emailed reports on event completion', starter: false, pro: false, institution: true, enterprise: true },
      { name: 'Role-Based Access Control (Admin / Editor / Viewer)', starter: 'Basic', pro: true, institution: true, enterprise: true },
      { name: 'AES-256 encryption & JWT refresh rotation', starter: true, pro: true, institution: true, enterprise: true },
      { name: 'Active session revocation & brute-force guard', starter: true, pro: true, institution: true, enterprise: true },
      { name: 'Organization audit logs', starter: false, pro: '30 days', institution: '1 year', enterprise: 'Custom' },
      { name: 'Support channel', starter: 'Community', pro: 'Email (48h)', institution: 'Priority (24h)', enterprise: 'Dedicated SLA' }
    ]
  }
];

export const PRICING_FAQS = [
  {
    q: 'Do students, alumni, or employers pay to verify certificates?',
    a: 'Never. Our public Verification Portal (/verify) and QR verification lookups are completely free and unlimited on every plan, including Starter — even if a verifier does not have a CampusCert Pro account.'
  },
  {
    q: 'Do I need a credit card to get started?',
    a: 'No. You can create a Starter workspace in under two minutes with no credit card required. If you choose Pro or Institution, you can start exploring your workspace first and coordinate billing activation when ready to scale.'
  },
  {
    q: 'How does annual billing work and how much do I save?',
    a: 'Switching to Annual billing saves 20% compared to monthly pricing — effectively giving you over two months free every year. For example, Pro drops from $25/mo to $20/mo ($240 billed annually) or ₹1,999/mo to ₹1,599/mo.'
  },
  {
    q: 'Are the AI Design Studio features included in the Starter plan?',
    a: 'The drag-and-drop Design Studio, dynamic fields, custom backgrounds, and PDFKit export are included on Starter. AI-powered features — AI Design Assistant, Sketch-to-Template AI, and the AI Background Frame Generator — unlock starting on the Pro plan.'
  },
  {
    q: 'What happens if an event temporarily needs more certificates than my monthly limit?',
    a: 'You never lose already-issued certificates or break verification links. Before a large convocation or hackathon, you can upgrade your plan tier or reach out to our team for a one-time batch burst allocation.'
  },
  {
    q: 'How is participant and certificate data kept secure?',
    a: 'Every workspace is organization-scoped with strict Role-Based Access Control (Super Admin, Admin, Editor, Viewer), JWT authentication with refresh rotation, active session revocation, CSV/XLSX formula-injection sanitization, AES-256 encryption, and unique tamper-proof CERT IDs.'
  },
  {
    q: 'Do you offer discounts for accredited universities or student-run nonprofits?',
    a: 'Yes. Verified student clubs, open-source communities, and accredited educational institutions qualify for special annual pricing. Contact our sales team with your institution domain and expected annual certificate volume.'
  },
  {
    q: 'Can we get GST invoices or pay via purchase order?',
    a: 'Institution and Enterprise plans support formal invoicing, purchase orders (PO), and multi-year campus contracts in both USD and INR.'
  }
];
