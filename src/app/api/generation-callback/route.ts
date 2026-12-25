import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { syncGeneration } from '@/lib/sync-generation';

export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  const params = new URL(request.url).searchParams;
  const cardId = params.get('cardId');
  const token = params.get('token');
  if (!cardId || !token) return new NextResponse(null, { status: 400 });
  const card = await prisma.apiLog.findUnique({ where: { cardId }, select: { callbackToken: true, taskId: true } });
  if (!card?.callbackToken || card.callbackToken !== token) return new NextResponse(null, { status: 404 });
  // A very fast callback may beat persistence of the task ID. Ask the provider to retry.
  if (!card.taskId) return new NextResponse(null, { status: 503 });
  try {
    // Never trust callback URLs/status; retrieve the result from the provider ourselves.
    await syncGeneration(cardId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Generation callback could not settle:', cardId, error);
    return new NextResponse(null, { status: 503 });
  }
}
