import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { hasPaidCardAccess } from '@/lib/card-entitlements';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const session = await auth();
  const cardId = new URL(request.url).searchParams.get('cardId');
  const paidAccess = !!session?.user?.id && !!cardId && await hasPaidCardAccess(session.user.id, cardId);
  return NextResponse.json({ paidAccess }, { headers: { 'Cache-Control': 'private, no-store' } });
}
