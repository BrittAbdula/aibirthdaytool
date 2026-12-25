import { prisma } from './prisma';
import { getEntitlements } from './pricing/entitlements';

export async function hasPaidCardAccess(userId: string, cardId: string): Promise<boolean> {
  const entitlements = await getEntitlements(userId);
  if (entitlements.hasPaidAccess) return true;
  const original = await prisma.apiLog.findUnique({ where: { cardId }, select: { userId: true, paidAccess: true } });
  if (original?.userId === userId && original.paidAccess) return true;
  const edited = await prisma.editedCard.findUnique({ where: { id: cardId }, select: {
    userId: true, originalCard: { select: { userId: true, paidAccess: true } },
  } });
  return edited?.userId === userId && edited.originalCard?.userId === userId && edited.originalCard.paidAccess === true;
}
