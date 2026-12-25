import { prisma } from '@/lib/prisma';
import { parseInteractiveCard } from '@/lib/interactive-card/document';
import { INTERACTIVE_CSP, renderInteractiveCard } from '@/lib/interactive-card/render';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ cardId: string }> }) {
  const { cardId } = await context.params;
  const edited = await prisma.editedCard.findUnique({ where: { id: cardId }, select: { editedContent: true, deleted: true } });
  const original = edited ? null : await prisma.apiLog.findUnique({ where: { cardId }, select: { responseContent: true, status: true } });
  const card = edited?.deleted || (original && original.status !== 'completed')
    ? null : parseInteractiveCard(edited?.editedContent || original?.responseContent);
  if (!card) return new Response('Card not found', { status: 404 });
  // Like /to/[cardId], the unguessable link grants recipient access, including private cards.
  // Documents contain data only and are always re-rendered through our trusted templates.
  return new Response(renderInteractiveCard(card, new URL(request.url).searchParams.get('still') === '1'), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': INTERACTIVE_CSP + '; sandbox allow-scripts',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
