import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';

type Stage = 'svg' | 'html' | 'image' | 'video' | 'director' | 'moment' | 'wording';

function reported(value: unknown) {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

// Count provider generation requests, including rejected outputs and network failures.
// Asset polling updates the original job's credits without creating another request row.
export function meteredModelFetch(cardId: string | null, stage: Stage, fetchImpl: typeof fetch = fetch): typeof fetch {
  let attempt = 0;
  return async (url, init) => {
    const row: Prisma.ModelCallUsageCreateInput = {
      cardId, stage, attempt: ++attempt, model: JSON.parse(String(init?.body)).model,
      provider: stage === 'director' ? 'openrouter' : 'kie', outcome: 'network_error', createdAt: new Date(),
    };
    try {
      const response = await fetchImpl(url, init);
      row.httpStatus = response.status;
      row.providerRequestId = response.headers.get('x-request-id');
      row.retryAfter = response.headers.get('retry-after');
      const raw = await response.text();
      row.outcome = response.ok ? 'invalid_response' : 'provider_error';
      try {
        const data = JSON.parse(raw);
        const usage = data?.usage;
        const input = reported(usage?.input_tokens ?? usage?.prompt_tokens);
        const output = reported(usage?.output_tokens ?? usage?.completion_tokens);
        row.inputTokens = input;
        row.outputTokens = output;
        row.totalTokens = reported(usage?.total_tokens) ?? (input != null && output != null ? input + output : undefined);
        row.credits = reported(data?.credits_consumed ?? data?.data?.creditsConsumed ?? data?.data?.credits_consumed);
        row.costUsd = stage === 'director' ? reported(usage?.cost) : undefined;
        row.providerModel = data?.model;
        row.providerRequestId ??= data?.id;
        row.taskId = data?.data?.taskId ?? data?.data?.task_id ?? data?.taskId ?? data?.task_id;
        const code = data?.error?.code ?? data?.code ?? data?.error?.type;
        if (response.status === 429 || response.status === 404 || [429, 404].includes(Number(data?.code))) {
          row.providerMessage = String(data?.error?.message ?? data?.msg ?? '').slice(0, 300) || null;
        }
        if (code != null) row.providerCode = String(code).slice(0, 100);
        if (!response.ok || data?.error || (data?.code != null && Number(data.code) !== 200)
          || (data?.status && data.status !== 'completed')) row.outcome = 'provider_error';
        else if (row.taskId) row.outcome = 'submitted';
        else if (data?.output || data?.choices) row.outcome = 'responded';
      } catch { /* Preserve the provider body for the normal parser. */ }
      return new Response(response.body === null ? null : raw, {
        status: response.status, statusText: response.statusText, headers: response.headers,
      });
    } catch (error) {
      if (init?.signal?.aborted) row.outcome = 'timeout';
      throw error;
    } finally {
      try { await prisma.modelCallUsage.create({ data: row }); }
      catch { console.error('Model call usage write failed', row); }
    }
  };
}

export async function settleModelCall(taskId: string, outcome: string, credits?: number) {
  try {
    await prisma.modelCallUsage.updateMany({ where: { taskId }, data: { outcome, credits } });
  } catch { console.error('Model job usage update failed', { taskId, outcome, credits }); }
}
