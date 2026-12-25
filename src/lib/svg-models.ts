export const FREE_SVG_MODEL = 'gpt-6-2-sol';
export const PREMIUM_SVG_MODEL = 'gpt-6-sol';
export const FALLBACK_SVG_MODEL = 'grok-4-7';
export const GEMINI_MODEL = 'gemini-4-hydrogen-openai';
export const FREE_MODEL_GROUPS_V1 = [
  { model: 'deepseek-v4-1-flash', percent: 60 },
  { model: 'gpt-6-2-sol', percent: 20 },
  { model: GEMINI_MODEL, percent: 20 },
] as const;
export const FREE_MODEL_GROUPS = [
  { model: FREE_SVG_MODEL, percent: 80 },
  { model: GEMINI_MODEL, percent: 20 },
] as const;

export function getSvgGenerationModel(modelLevel: string): string {
  return modelLevel === 'PREMIUM' ? PREMIUM_SVG_MODEL : FREE_SVG_MODEL;
}

export async function freeExperimentModel(userId: string) {
  // Preserve the original buckets: former DeepSeek users join GPT, and Gemini users stay in Gemini.
  const bytes = new TextEncoder().encode('free-card-v1/' + userId);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const bucket = new DataView(digest).getUint32(0) % 100;
  let threshold = 0;
  for (const group of FREE_MODEL_GROUPS) {
    threshold += group.percent;
    if (bucket < threshold) return group.model;
  }
  throw new Error('Free model allocations must total 100');
}
