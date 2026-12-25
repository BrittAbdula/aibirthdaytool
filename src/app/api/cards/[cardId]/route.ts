import { NextResponse } from 'next/server'
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { fetchSvgContent } from '@/lib/utils';
import { Prisma } from '@prisma/client';

export async function GET(
  request: Request,
  context: { params: Promise<{ cardId: string }> }
) {
  const { cardId } = await context.params
  const cardType = request.url.split('cardType=')[1]
  try {
    const card = await prisma.editedCard.findUnique({
      where: { id: cardId },
    })
    if (!card) {
      // return NextResponse.json({ error: 'Card not found' }, { status: 404 })
      const originalCard = await prisma.apiLog.findUnique({
        where: { cardId },
        select: {
          responseContent: true,
          userId: true,
          cardId: true,
          cardType: true,
          r2Url: true,
          id: true,
          userInputs: true,
        }
      })
      if (originalCard) {
        let editedContent = originalCard.responseContent;
        const isSvgUrl = (url?: string | null) => !!url && url.toLowerCase().endsWith('.svg');

        if (!editedContent && isSvgUrl(originalCard.r2Url)) {
          editedContent = await fetchSvgContent(originalCard.r2Url) || '';
        }

        // Extract values from userInputs
        const owner = originalCard.userId && (await auth())?.user?.id === originalCard.userId
        const userInputs = owner ? originalCard.userInputs as Prisma.JsonObject : null;

        // Since userInputs is stored as a Record<string, any> and not an array
        let relationshipValue = "";
        let messageValue = "";
        let recipientName = "";
        let senderName = "";
        let requirements = "";
        let isPublic = false;
        // Check if userInputs is an object with direct key-value pairs
        if (userInputs) {
          relationshipValue =
            (userInputs.relationship as string) ||
            (userInputs.to as string) ||
            "";
          messageValue = (userInputs.message as string) || "";
          recipientName = (userInputs.recipientName as string)?.trim() || "";
          senderName = (userInputs.signed as string) || "";
          requirements = (userInputs.cardRequirements as string) || "";
          const rawIsPublic = userInputs.isPublic;
          if (typeof rawIsPublic === 'boolean') {
            isPublic = rawIsPublic;
          }
        }

        return NextResponse.json({
          id: null,
          mine: !!owner,
          originalCardId: originalCard.cardId,
          editedContent: editedContent || '',
          cardType: originalCard.cardType,
          r2Url: originalCard.r2Url,
          relationship: relationshipValue,
          message: messageValue,
          recipientName: recipientName,
          senderName: senderName,
          requirements: requirements,
          isPublic: isPublic
        })
      } else {
        const responseContent = await fetchSvgContent(`https://store.celeprime.com/${cardType}.svg`) || ''
        return NextResponse.json({ responseContent })
      }
    } else {
      if (card.deleted) return NextResponse.json({ error: 'Card not found' }, { status: 404 })
      // Reply data belongs to the sender's dashboard, never to the remix editor.
      const { momentResponse, userId, requirements, ...editable } = card
      const owner = userId && (await auth())?.user?.id === userId
      if (!editable.editedContent && editable.r2Url?.startsWith('https://store.celeprime.com/cards/') && editable.r2Url.endsWith('.svg')) {
        editable.editedContent = await fetchSvgContent(editable.r2Url) || ''
      }
      return NextResponse.json({ ...editable, mine: !!owner, ...(owner ? { requirements } : {}) })
    }
  } catch (error) {
    console.error('Error fetching card:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
