import type { MonetizationEventInput } from '@/lib/monetization';

export function trackMonetizationEvent(input: MonetizationEventInput): void {
  fetch('/api/monetization-events/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    keepalive: true,
  }).catch(() => {
    // Analytics must never block checkout or card creation.
  });
}

export function redirectToCheckout(checkout: { url: string; stripeSessionId?: string }): void {
  if (checkout.stripeSessionId) {
    trackMonetizationEvent({
      eventType: 'checkout_redirect_started',
      stripeSessionId: checkout.stripeSessionId,
      path: window.location.pathname,
    });
  }
  window.location.href = checkout.url;
}
