import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import {
  isServerMonetizationEvent,
  normalizeMonetizationEventInput,
  recordCreatorRetentionMilestones,
  recordMonetizationEvent,
} from '@/lib/monetization';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = normalizeMonetizationEventInput(body);
    if (isServerMonetizationEvent(input.eventType)) return new NextResponse(null, { status: 400 });

    const session = await auth();
    const userId = session?.user?.id || null;
    let checkout: { stripeSessionId: string | null; plan: string | null; source: string | null } | undefined;
    if (['checkout_redirect_started', 'checkout_success_return', 'checkout_cancelled'].includes(input.eventType)) {
      // Cancel URLs are fixed before Stripe allocates a session ID. Resolve the
      // per-attempt reference and inherit attribution from the server-side row.
      const checkoutRef = input.metadata?.checkoutRef;
      const identifier = input.stripeSessionId
        ? { stripeSessionId: input.stripeSessionId }
        : typeof checkoutRef === 'string' && /^[0-9a-f-]{36}$/i.test(checkoutRef)
          ? { metadata: { path: ['checkoutRef'], equals: checkoutRef } }
          : null;
      const created = userId && identifier ? await prisma.monetizationEvent.findFirst({
        where: { eventType: 'checkout_session_created', userId, ...identifier },
        select: { stripeSessionId: true, plan: true, source: true },
      }) : null;
      checkout = created ?? { stripeSessionId: null, plan: null, source: null };
      if (input.eventType === 'checkout_redirect_started' && !created) {
        return new NextResponse(null, { status: 400 });
      }
    }
    await recordMonetizationEvent({
      ...input,
      ...checkout,
      userId,
    });
    if (body.eventType === 'creator_workspace_view' && session?.user?.id) {
      await recordCreatorRetentionMilestones(session.user.id);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Invalid monetization event' },
      { status: 400 }
    );
  }
}
