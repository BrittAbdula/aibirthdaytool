import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ASYNC_GENERATION_MODELS, TEMPORARY_IMAGE_PREFIX, syncGeneration } from '@/lib/sync-generation';
import { ANIMATED_DEADLINE_MS } from '@/lib/generation-jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
/** Schedule with Authorization: Bearer GENERATION_RECONCILE_SECRET; never starts a new generation. */
export async function POST(request: Request) {
  const secret = process.env.GENERATION_RECONCILE_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return new NextResponse(null, { status: 401 });
  const after = Number(new URL(request.url).searchParams.get('after') || 0);
  if (!Number.isSafeInteger(after) || after < 0) return new NextResponse(null, { status: 400 });
  const animatedOnly = new URL(request.url).searchParams.get('animated') === '1';
  const cards = await prisma.apiLog.findMany({
    where: { id: { gt: after }, OR: [
      { status: { in: ['pending', 'processing'] }, promptVersion: { in: ['html', 'svg'] },
        timestamp: { lte: new Date(Date.now() - ANIMATED_DEADLINE_MS) } },
      ...(!animatedOnly ? [{ status: { in: ['pending', 'processing'] }, taskId: { not: null },
        OR: [{ promptVersion: { in: ASYNC_GENERATION_MODELS } }, { promptVersion: { contains: 'seedance' } }] },
      { status: 'completed', r2Url: { startsWith: TEMPORARY_IMAGE_PREFIX } }] : []),
    ] },
    orderBy: { id: 'asc' }, take: 10, select: { id: true, cardId: true },
  });
  const results = [];
  for (let index = 0; index < cards.length; index += 3) {
    results.push(...await Promise.all(cards.slice(index, index + 3).map(async card => {
      try { return { cardId: card.cardId, status: (await syncGeneration(card.cardId)).status }; }
      catch (error) {
        console.error('Generation recovery failed:', card.cardId, error);
        return { cardId: card.cardId, status: 'retry_needed' };
      }
    })));
  }
  return NextResponse.json({ results, nextCursor: cards.length === 10 ? cards[cards.length - 1].id : null });
}
