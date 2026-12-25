import { Prisma } from '@prisma/client'
import { replyLabel } from '@/lib/card-replies'
import { auth } from '@/auth'
import { Metadata } from "next"
import GalleryHeader from '@/components/gallery/GalleryHeader'
import SignedOut from '@/components/my-cards/SignedOut'
import { cardSource, groupPeople, mailSummary } from '@/lib/my-cards'
import { prisma } from '@/lib/prisma'
import { MyCardsClient } from './my-cards-client'
import type { ApiLogEntry, EditedCardEntry } from './types'

export const metadata: Metadata = {
  title: "My Cards Collection | MewTruCard",
  description: "Access your personalized greeting card collection, view your previously sent cards, and manage your AI-generated greeting cards all in one convenient dashboard. Create, edit, and share your special memories.",
};

function textField(value: unknown, key: string): string | undefined {
  const field = value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined
  return typeof field === 'string' && field.trim() ? field.trim() : undefined
}

export default async function MyCardsPage() {
  const session = await auth()

  if (!session?.user?.id) {
    return <div className="min-h-screen bg-[#FFF8F6] text-[#202A3D]"><SignedOut /></div>
  }

  const userId = session.user.id
  const [generatedCardsData, sentCardsData, recipientRows] = await Promise.all([
    prisma.apiLog.findMany({
      where: { userId },
      orderBy: { timestamp: 'desc' },
      take: 100,
      select: {
        id: true,
        cardId: true,
        cardType: true,
        timestamp: true,
        status: true,
        responseContent: true,
        errorMessage: true,
        r2Url: true,
        userInputs: true,
        editedCards: { where: { userId, deleted: false }, select: { id: true }, take: 1 },
      }
    }),
    prisma.editedCard.findMany({
      where: { userId, deleted: false },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        cardType: true,
        r2Url: true,
        editedContent: true,
        model: true,
        relationship: true,
        recipientName: true,
        senderName: true,
        customUrl: true,
        message: true,
        createdAt: true,
        momentResponse: true,
      }
    }),
    prisma.editedCard.findMany({
      where: { userId, deleted: false, relationship: { not: null }, recipientName: { not: null } },
      select: { relationship: true, recipientName: true, senderName: true, createdAt: true },
      orderBy: { createdAt: 'desc' }
    })
  ])

  // Card markup can be long, so it only travels when there is no uploaded picture to show.
  const generatedCards: ApiLogEntry[] = generatedCardsData.map(({ userInputs, editedCards, responseContent, ...card }) => ({
    ...card,
    id: Number(card.id),
    responseContent: card.r2Url ? null : responseContent,
    recipientName: textField(userInputs, 'recipientName'),
    shared: editedCards.length > 0,
  }))

  // The same template may have thousands of distinct share links.
  const shareIds = sentCardsData.map(card => card.id)
  const viewed = shareIds.length ? await prisma.$queryRaw<{ shareId: string }[]>(Prisma.sql`
    SELECT DISTINCT metadata->>'shareId' AS "shareId"
    FROM "MonetizationEvent"
    WHERE "eventType" = 'recipient_opened' AND "userId" IS DISTINCT FROM ${userId}
      AND metadata->>'shareId' IN (${Prisma.join(shareIds)})
  `) : []
  const viewedCardIds = new Set(viewed.map(row => row.shareId))

  const sentCards: EditedCardEntry[] = sentCardsData.map(({ momentResponse, editedContent, ...card }) => ({
    ...card,
    r2Url: cardSource({ r2Url: card.r2Url, responseContent: editedContent }) || null,
    opened: viewedCardIds.has(card.id),
    reply: replyLabel(momentResponse),
    repliedAt: textField(momentResponse, 'answeredAt'),
  }))

  const people = groupPeople(recipientRows)

  return (
    <main className="min-h-screen bg-[#FFF8F6] text-[#202A3D]">
      <GalleryHeader title="My cards">{mailSummary(people.length, sentCards)}</GalleryHeader>
      <MyCardsClient
        initialGeneratedCards={generatedCards}
        initialSentCards={sentCards}
        initialRecipientRelationships={people}
      />
    </main>
  )
}
