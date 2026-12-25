import { auth } from '@/auth'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { isInteractiveCardUrl } from '@/lib/interactive-card/document'
import { cache } from 'react'
import { Metadata, ResolvingMetadata } from 'next'
import SpotifyPlayer from '@/components/SpotifyPlayer'
import RecipientActions from '@/components/recipient/RecipientActions'
import RecipientMessage from '@/components/recipient/RecipientMessage'
import RecipientStage from '@/components/recipient/RecipientStage'
import MomentExperience from '@/components/moment/MomentExperience'
import { isApology, occasionGroup } from '@/lib/card-intent'
import { postmark, stationeryFor } from '@/lib/envelope'
import { parseMomentConfig, parseMomentResponse } from '@/lib/moment-config'

interface Props {
  params: Promise<{ cardId: string }>
}

const getCard = cache(async (cardId: string) => {
  if (cardId === 'test-card' || cardId === 'demo') {
     return {
       id: 'test-card',
       userId: null,
       originalCardId: 'test-card',
       cardType: 'birthday',
       editedContent: '',
       r2Url: 'https://store.celeprime.com/cdn-cgi/imagedelivery/DEOVdDdfeGzASe0KdtD7FA/edf4d096-3a78-4840-4ead-cc7f2aa7f700/public',
       spotifyTrackId: null,
       message: 'Happy Birthday! This card has magical vibes now.',
       customUrl: 'test-card',
       recipientName: 'June',
       senderName: 'Sam',
       createdAt: new Date(),
       momentConfig: null,
       momentResponse: null
     }
  }

  // 尝试通过 ID 或自定义 URL 查找卡片
  const card = await prisma.editedCard.findFirst({
    where: {
      deleted: false,
      OR: [
        { id: cardId },
        { customUrl: cardId }
      ]
    },
    orderBy: {
      createdAt: 'desc'
    },
    select: {
      id: true,
      userId: true,
      originalCardId: true,
      cardType: true,
      editedContent: true,
      r2Url: true,
      spotifyTrackId: true,
      message: true,
      customUrl: true,
      recipientName: true,
      senderName: true,
      createdAt: true,
      momentConfig: true,
      momentResponse: true
    }
  })

  return card
})

export async function generateMetadata(
  { params }: Props,
  parent: ResolvingMetadata
): Promise<Metadata> {
  const { cardId } = await params
  const card = await getCard(cardId)

  if (!card) {
    return {
      title: 'Card Not Found',
    }
  }

  const imageUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/api/og/${card.id}`
  const cardPath = card.customUrl || card.id
  const url = `${process.env.NEXT_PUBLIC_BASE_URL}/to/${cardPath}`

  const occasion = occasionGroup(card.cardType)
  const title = occasion === 'birthday' ? 'A birthday surprise for you' :
    occasion === 'sorry' ? 'Something I wanted to say' :
    occasion === 'thankyou' ? 'A little thank-you, just for you' : 'Someone made you a card'
  const description = occasion === 'sorry' ? 'Open this note whenever you’re ready.' :
    isInteractiveCardUrl(card.r2Url) ? 'Open the card and touch the illustration to discover one more line.' :
      'Open the envelope to read your message.'

  return {
    title,
    description,
    robots: {
      index: false,
      follow: false,
    },
    openGraph: {
      title,
      description,
      url,
      siteName: 'MewTruCard',
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
      locale: 'en_US',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [imageUrl],
    },
    alternates: {
      canonical: url,
    },
    other: {
      'og:image:width': '1200',
      'og:image:height': '630',
    },
  }
}

export default async function EditedCardPage({ params }: Props) {
  const { cardId } = await params
  const card = await getCard(cardId)

  if (!card) {
    notFound()
  }

  const config = parseMomentConfig(card.momentConfig)
  const momentConfig = config?.type === 'will-you' && !isApology(card.cardType) ? config : null
  const ownCard = !!card.userId && (await auth())?.user?.id === card.userId
  const interactive = isInteractiveCardUrl(card.r2Url)
  const src = card.editedContent && !interactive
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(card.editedContent)}`
    : card.r2Url || ''

  return (
    <RecipientStage
      key={card.id}
      editedCardId={card.id}
      originalCardId={card.originalCardId}
      cardType={card.cardType}
      src={src}
      interactive={interactive}
      recipientName={card.recipientName}
      senderName={card.senderName}
      postmark={postmark(card.createdAt)}
      ownCard={ownCard}
      letter={interactive ? null : momentConfig ? (
        <MomentExperience
          editedCardId={card.id}
          recipientName={card.recipientName}
          message={card.message}
          config={momentConfig}
          existingResponse={parseMomentResponse(card.momentResponse)}
          accent={stationeryFor(card.cardType).accent}
        />
      ) : card.message?.trim() ? (
        <RecipientMessage message={card.message} recipientName={card.recipientName} senderName={card.senderName} />
      ) : null}
      music={card.spotifyTrackId ? <SpotifyPlayer trackId={card.spotifyTrackId} /> : null}
    >
      <RecipientActions
        ownCard={ownCard}
        editedCardId={card.id}
        originalCardId={card.originalCardId}
        cardType={card.cardType}
        senderName={card.senderName}
        canReply={!!card.userId && !momentConfig && !card.momentResponse}
      />
    </RecipientStage>
  )
}
