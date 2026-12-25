import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { FREE_SVG_MODEL, GEMINI_MODEL } from './svg-models';

export const ANIMATED_DEADLINE_MS = 10 * 60 * 1000;

export async function generationRequestId(userId: string, requestId: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${userId}:${requestId}`));
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

/** At-least-once queue delivery must not run the provider or charge twice. */
export async function claimGeneration(cardId: string) {
  const rows = await prisma.$queryRaw<{ cardId: string }[]>(Prisma.sql`
    UPDATE "ApiLog" SET status = 'processing',
      -- Old queued reservations retain their V1 assignment. Record the model the V2 worker will use.
      "freeModelV2" = COALESCE("freeModelV2", CASE
        WHEN "freeModelV1" = ${GEMINI_MODEL} THEN ${GEMINI_MODEL}
        WHEN "freeModelV1" IS NOT NULL THEN ${FREE_SVG_MODEL}
      END)
    WHERE "cardId" = ${cardId} AND status = 'pending'
      AND timestamp > now() - interval '10 minutes'
    RETURNING "cardId"
  `);
  return rows.length > 0;
}

export async function enqueueGeneration(cardId: string) {
  const { getCloudflareContext } = await import('@opennextjs/cloudflare');
  const { env } = await getCloudflareContext({ async: true });
  const queue = (env as unknown as { ANIMATED_GENERATIONS?: { send: (body: { cardId: string }) => Promise<void> } }).ANIMATED_GENERATIONS;
  if (!queue) throw new Error('Generation queue is unavailable');
  await queue.send({ cardId });
}
