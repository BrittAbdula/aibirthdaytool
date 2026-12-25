export const INTERACTIVE_SAMPLES = [
  { id: 'skate-birthday', occasion: 'birthday', label: 'One more lap', note: 'For your favourite troublemaker', category: 'Birthday', color: '#f0dbb7' },
  { id: 'constellation-love', occasion: 'love', label: 'Same sky', note: 'A little closer, wherever you are', category: 'Love', color: '#161d34' },
  { id: 'ramen-sorry', occasion: 'sorry', label: 'I owe you noodles', note: 'A small apology, with extra egg', category: 'Sorry', color: '#f4d970' },
  { id: 'quilt-thanks', occasion: 'thank-you', label: 'Every version of you', note: 'For the person who makes room', category: 'Thank you', color: '#efe1cf' },
  { id: 'train-congrats', occasion: 'congratulations', label: 'Your next chapter', note: 'A ticket to something wonderful', category: 'Congratulations', color: '#e9e4d9' },
  { id: 'bookshop-comfort', occasion: 'get-well', label: 'Here with you', note: 'A quiet place to feel cared for', category: 'Thinking of you', color: '#e8dfd0' },
] as const;

export type InteractiveSample = typeof INTERACTIVE_SAMPLES[number];
export type SampleSurface = 'homepage' | 'generator';

export function sampleForOccasion(occasion: string): InteractiveSample {
  if (['sorry-link', 'apology', 'forgive-me'].includes(occasion)) return INTERACTIVE_SAMPLES[2];
  if (['anniversary', 'valentine', 'wedding'].includes(occasion)) return INTERACTIVE_SAMPLES[1];
  if (['graduation', 'good-luck', 'goodluck'].includes(occasion)) return INTERACTIVE_SAMPLES[4];
  if (occasion === 'thankyou') return INTERACTIVE_SAMPLES[3];
  if (['comfort', 'sympathy', 'thinking-of-you'].includes(occasion)) return INTERACTIVE_SAMPLES[5];
  return INTERACTIVE_SAMPLES.find(sample => sample.occasion === occasion) || INTERACTIVE_SAMPLES[0];
}

export function sampleAttribution(value: unknown): { sampleId: string; surface: SampleSurface } | null {
  if (!value || typeof value !== 'object') return null;
  const { sampleId, surface } = value as Record<string, unknown>;
  if (typeof sampleId !== 'string' || !INTERACTIVE_SAMPLES.some(sample => sample.id === sampleId)
    || (surface !== 'homepage' && surface !== 'generator')) return null;
  return { sampleId, surface };
}
