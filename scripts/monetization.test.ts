import assert from 'node:assert/strict';
import {
  MONETIZATION_EVENT_TYPES,
  isServerMonetizationEvent,
  normalizeMonetizationEventInput,
} from '../src/lib/monetization';

assert.ok(MONETIZATION_EVENT_TYPES.includes('premium_modal_view'));
assert.ok(MONETIZATION_EVENT_TYPES.includes('checkout_session_created'));
assert.ok(MONETIZATION_EVENT_TYPES.includes('checkout_session_create_failed'));
assert.ok(MONETIZATION_EVENT_TYPES.includes('subscription_activated'));
assert.ok(MONETIZATION_EVENT_TYPES.includes('creator_batch_preview_completed'));
assert.ok(MONETIZATION_EVENT_TYPES.includes('creator_day_30_retained'));
for (const eventType of ['checkout_session_expired', 'checkout_payment_failed', 'pack_purchase_completed', 'subscription_activated', 'checkout_session_created'] as const) {
  assert.ok(MONETIZATION_EVENT_TYPES.includes(eventType));
  assert.equal(isServerMonetizationEvent(eventType), true);
}
assert.equal(isServerMonetizationEvent('checkout_redirect_started'), false);

assert.equal(isServerMonetizationEvent('wording_requested'), true);
const sessionId = '229ced5b-a184-43da-a216-245e529132cf';
const event = normalizeMonetizationEventInput({
  eventType: 'emotion_selected', path: '/personal', errorMessage: 'Private',
  metadata: { sessionId, goal: 'heard', detail: 'Private', recipientName: 'Taylor' },
});
assert.deepEqual(event.metadata, { sessionId, goal: 'heard' });
assert.equal(event.path, null);
assert.equal(event.errorMessage, null);
const normalized = normalizeMonetizationEventInput({
  eventType: 'checkout_session_created',
  plan: 'monthly',
  source: 'pricing_page_monthly',
  path: '/pricing?billing=monthly',
  stripeSessionId: 'cs_test_123',
  metadata: { taskSize: 12, recipientName: 'Private Name' },
});

assert.equal(normalized.eventType, 'checkout_session_created');
assert.equal(normalized.plan, 'monthly');
assert.equal(normalized.source, 'pricing_page_monthly');
assert.equal(normalized.path, '/pricing');
assert.equal(normalized.stripeSessionId, 'cs_test_123');
assert.deepEqual(normalized.metadata, { taskSize: 12 });

assert.throws(() => normalizeMonetizationEventInput({ eventType: 'not_real' }));
assert.throws(() => normalizeMonetizationEventInput({ eventType: 'pricing_cta_click', plan: 'weekly' }));
assert.equal(normalizeMonetizationEventInput({ eventType: 'pricing_page_view', path: 'https://evil.example' }).path, null);

console.log('monetization rules ok');
