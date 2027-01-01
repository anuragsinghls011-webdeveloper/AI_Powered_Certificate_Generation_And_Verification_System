import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from '../App';
import LandingPage from './LandingPage';
import PricingPage from './PricingPage';
import { useAuth } from '../auth/AuthContext';
import { sanitizePlanSelection } from '../data/pricingPlans';

jest.mock('../auth/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
  API: '/api'
}));

function renderIntoHost(element) {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(element);
  });
  return {
    host,
    cleanup: () => {
      act(() => root.unmount());
      host.remove();
      window.history.replaceState(null, '', '/');
      delete global.IS_REACT_ACT_ENVIRONMENT;
    }
  };
}

function setInputValue(el, value) {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

beforeEach(() => {
  window.scrollTo = jest.fn();
  Element.prototype.scrollIntoView = jest.fn();
  window.history.replaceState(null, '', '/');
});

test('public /pricing route renders without authentication', async () => {
  useAuth.mockReturnValue({ user: null, membership: null, loading: false });
  window.history.replaceState(null, '', '/pricing');
  const { host, cleanup } = renderIntoHost(<App />);
  try {
    // Allow React.lazy PricingPage to resolve
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(host.querySelector('[data-testid="pricing-page"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="pricing-card-starter"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="pricing-card-pro"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="pricing-card-institution"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="pricing-card-enterprise"]')).toBeTruthy();
  } finally {
    cleanup();
  }
});

test('public /pricing route is also accessible when signed in', async () => {
  useAuth.mockReturnValue({
    user: { id: 'u-1', name: 'Test Admin' },
    membership: { organization_id: 'org-1', role: 'admin' },
    loading: false
  });
  window.history.replaceState(null, '', '/pricing');
  const { host, cleanup } = renderIntoHost(<App />);
  try {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(host.querySelector('[data-testid="pricing-page"]')).toBeTruthy();
    expect(host.textContent).toContain('Open Workspace');
  } finally {
    cleanup();
  }
});

test('landing page includes public pricing section and navigates to full pricing', () => {
  const onPricing = jest.fn();
  const onRegister = jest.fn();
  const { host, cleanup } = renderIntoHost(
    <LandingPage
      onLogin={jest.fn()}
      onRegister={onRegister}
      onVerify={jest.fn()}
      onPricing={onPricing}
    />
  );
  try {
    expect(host.querySelector('#pricing')).toBeTruthy();
    expect(host.querySelector('[data-testid="price-amount-pro"]').textContent).toBe('$20');

    // Toggle billing to monthly
    act(() => {
      host.querySelector('[data-testid="billing-monthly"]').click();
    });
    expect(host.querySelector('[data-testid="price-amount-pro"]').textContent).toBe('$25');
    expect(host.querySelector('[data-testid="price-amount-institution"]').textContent).toBe('$75');

    // Toggle currency to INR
    act(() => {
      host.querySelector('[data-testid="currency-inr"]').click();
    });
    expect(host.querySelector('[data-testid="price-amount-pro"]').textContent).toBe('₹1,999');

    // Switch back to annual INR
    act(() => {
      host.querySelector('[data-testid="billing-annual"]').click();
    });
    expect(host.querySelector('[data-testid="price-amount-pro"]').textContent).toBe('₹1,599');

    // Selecting Pro plan forwards plan, billing, and currency
    act(() => {
      host.querySelector('[data-testid="pricing-cta-pro"]').click();
    });
    expect(onRegister).toHaveBeenCalledWith('pro', 'annual', 'INR');

    // Clicking "Compare all features & FAQs" triggers full pricing page callback
    act(() => {
      host.querySelector('[data-testid="view-full-pricing-btn"]').click();
    });
    expect(onPricing).toHaveBeenCalledTimes(1);
  } finally {
    cleanup();
  }
});

test('pricing page FAQ accordion, mobile compare tabs, and enterprise modal validate correctly', () => {
  const { host, cleanup } = renderIntoHost(
    <PricingPage
      onBack={jest.fn()}
      onLogin={jest.fn()}
      onRegister={jest.fn()}
      onVerify={jest.fn()}
    />
  );
  try {
    // FAQ 0 starts open; clicking FAQ 1 opens it and closes FAQ 0
    expect(host.querySelector('[data-testid="faq-toggle-0"]').getAttribute('aria-expanded')).toBe('true');
    act(() => {
      host.querySelector('[data-testid="faq-toggle-1"]').click();
    });
    expect(host.querySelector('[data-testid="faq-toggle-0"]').getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('[data-testid="faq-toggle-1"]').getAttribute('aria-expanded')).toBe('true');

    // Mobile comparison tab switching
    const entTab = host.querySelector('[data-testid="compare-tab-enterprise"]');
    act(() => {
      entTab.click();
    });
    expect(entTab.getAttribute('aria-selected')).toBe('true');

    // Open Enterprise sales modal and test validation
    act(() => {
      host.querySelector('[data-testid="pricing-cta-enterprise"]').click();
    });
    expect(host.querySelector('[role="dialog"]')).toBeTruthy();

    act(() => {
      host.querySelector('[data-testid="sales-submit"]').click();
    });
    expect(host.querySelector('[data-testid="sales-error"]')).toBeTruthy();

    act(() => {
      setInputValue(host.querySelector('[data-testid="sales-name"]'), 'Dr. Ananya Sharma');
      setInputValue(host.querySelector('[data-testid="sales-email"]'), 'ananya@university.edu');
      setInputValue(host.querySelector('[data-testid="sales-org"]'), 'National Institute');
    });
    act(() => {
      host.querySelector('[data-testid="sales-submit"]').click();
    });
    expect(host.querySelector('[data-testid="sales-modal-success"]')).toBeTruthy();
  } finally {
    cleanup();
  }
});

test('sanitizePlanSelection strictly allow-lists plan and billing params', () => {
  expect(sanitizePlanSelection('pro', 'annual')).toEqual({ id: 'pro', name: 'Pro', billing: 'annual' });
  expect(sanitizePlanSelection('enterprise', 'monthly')).toBeNull();
  expect(sanitizePlanSelection('<script>', 'annual')).toBeNull();
  expect(sanitizePlanSelection('starter', 'weird')).toEqual({ id: 'starter', name: 'Starter', billing: 'annual' });
});
