'use client';

import { trackMonetizationEvent } from './monetization-client';
import { sampleAttribution, type SampleSurface } from './interactive-samples';

export function trackSample(sampleId: string, surface: SampleSurface, event: 'view' | 'try' | 'reveal' | 'create') {
  trackMonetizationEvent({ eventType: `interactive_sample_${event}`, source: surface,
    path: window.location.pathname, metadata: { sampleId, surface } });
  if (event === 'create') {
    try { sessionStorage.setItem('interactive-sample-attribution', JSON.stringify({ sampleId, surface })); } catch { /* Optional attribution. */ }
  }
}

export function getSampleAttribution() {
  try { return sampleAttribution(JSON.parse(sessionStorage.getItem('interactive-sample-attribution') || 'null')); }
  catch { return null; }
}
