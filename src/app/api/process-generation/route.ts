import { NextResponse } from 'next/server';
import { claimGeneration } from '@/lib/generation-jobs';
import { runGeneration } from '@/lib/run-generation';
import { syncGeneration } from '@/lib/sync-generation';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function POST(request: Request) {
  const secret = process.env.GENERATION_RECONCILE_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return new NextResponse(null, { status: 401 });
  const { cardId } = await request.json();
  if (typeof cardId !== 'string' || !/^[\w-]{10,64}$/.test(cardId)) return new NextResponse(null, { status: 400 });
  if (await claimGeneration(cardId)) await runGeneration(cardId);
  const card = await syncGeneration(cardId);
  return NextResponse.json({ status: card.status });
}
