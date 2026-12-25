import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { uploadSvgToR2 } from '@/lib/r2'
import { auth } from '@/auth'
import { interactiveCardUrl, parseInteractiveCard } from '@/lib/interactive-card/document'
import { quickCards, quickDocument, type QuickType } from '@/lib/quick-card'
import { parseMomentConfig } from '@/lib/moment-config'

export async function POST(request: Request) {
  try {
    const session = await auth()
    const userId = session?.user?.id || null

    const body = await request.json()
    const { editedCardId, originalCardId, spotifyTrackId, customUrl, publishToGallery, requirements, momentConfig } = body
    let { cardType, editedContent, relationship, message, r2Url, senderName, recipientName } = body
    let model: string | null = null
    if (body.shareOriginal === true) {
      if (!userId || editedCardId || typeof originalCardId !== 'string' || !originalCardId) return NextResponse.json({ error: 'Invalid share' }, { status: 400 })
      const card = await prisma.apiLog.findUnique({
        where: { cardId: originalCardId, userId, status: 'completed' },
        select: { userInputs: true, responseContent: true, cardType: true, r2Url: true, promptVersion: true }
      })
      if (!card) return NextResponse.json({ error: 'Card not found' }, { status: 404 })
      const fields = (card.userInputs || {}) as Record<string, string>
      model = card.promptVersion
      cardType = card.cardType
      r2Url = card.r2Url
      editedContent = !r2Url || card.promptVersion.startsWith('html-') ? card.responseContent : ''
      relationship = fields.to || fields.relationship
      message = card.promptVersion.startsWith('html-') ? null : fields.message
      recipientName = fields.recipientName
      senderName = fields.signed
    }

    // momentConfig: validated object to set, explicit null to clear, undefined to leave untouched
    let momentConfigUpdate: Prisma.NullTypes.JsonNull | ReturnType<typeof parseMomentConfig> & {} | undefined
    if (momentConfig === null) {
      momentConfigUpdate = Prisma.JsonNull
    } else if (momentConfig !== undefined) {
      const parsed = parseMomentConfig(momentConfig)
      if (!parsed) {
        return NextResponse.json({ error: 'Invalid moment configuration' }, { status: 400 })
      }
      momentConfigUpdate = parsed
    }
    // Older clients sent isPublic=true by default. Require an explicit new opt-in.
    let publicVisibility = body.shareOriginal !== true && publishToGallery === true
    if (editedCardId) {
      const existing = await prisma.editedCard.findUnique({ where: { id: editedCardId }, select: { userId: true, isPublic: true, deleted: true } })
      if (!userId || existing?.userId !== userId || existing.deleted) return NextResponse.json({ error: 'Card not found' }, { status: 404 })
      if (typeof publishToGallery !== 'boolean') publicVisibility = existing.isPublic
    }

    // Helper function to determine if URL is a video
    const isVideo = (url?: string) => {
      if (!url) return false;
      const videoExtensions = ['.mp4', '.mov', '.avi', '.webm', '.ogg'];
      return videoExtensions.some(ext => url.toLowerCase().includes(ext));
    };

    const createdAt = new Date()
    const interactiveDocument = parseInteractiveCard(editedContent)
    if (!editedCardId && typeof originalCardId === 'string' && originalCardId.startsWith('quick-')) {
      if (typeof cardType !== 'string' || !Object.hasOwn(quickCards, cardType) || originalCardId !== 'quick-' + cardType || !interactiveDocument) {
        return NextResponse.json({ error: 'Invalid quick card' }, { status: 400 })
      }
      // One non-user template per occasion keeps the original-card FK valid even on a fresh database.
      model = 'html-v1:quick'
      await prisma.apiLog.upsert({
        where: { cardId: originalCardId },
        create: {
          cardId: originalCardId, cardType, userInputs: {}, promptVersion: model,
          responseContent: JSON.stringify(quickDocument(cardType as QuickType)), isPublic: false,
          tokensUsed: 0, duration: 0, status: 'template',
        },
        update: {},
      })
    } else if (!model && originalCardId) {
      const original = await prisma.apiLog.findUnique({ where: { cardId: originalCardId }, select: { promptVersion: true } })
      model = original?.promptVersion || null
    }
    const interactive = /^html-v[12]:/.test(model || '') || !!interactiveDocument
    if (interactive && !interactiveDocument) {
      return NextResponse.json({ error: 'Add a greeting, surprise, and tap hint before saving this interactive card.' }, { status: 400 })
    }
    
    if (editedCardId) {
      // For videos, use the r2Url directly without uploading SVG content
      // For images/SVG, upload the edited content if available
      let r2UrlImage: string;
      let finalEditedContent: string;

      if (interactiveDocument) {
        r2UrlImage = interactiveCardUrl(editedCardId);
        finalEditedContent = JSON.stringify(interactiveDocument);
      } else if (isVideo(r2Url)) {
        // For videos: use the video URL directly and clear SVG content
        r2UrlImage = r2Url;
        finalEditedContent = ''; // Videos don't have SVG content, use empty string
      } else {
        // For images/SVG: upload edited content if available, otherwise use existing r2Url
        r2UrlImage = editedContent ? await uploadSvgToR2(editedContent, editedCardId, createdAt) : r2Url;
        finalEditedContent = editedContent || '';
      }

      await prisma.editedCard.update({
        where: { id: editedCardId },
        data: {
          editedContent: finalEditedContent,
          spotifyTrackId,
          r2Url: r2UrlImage,
          userId,
          customUrl,
          relationship,
          message,
          isPublic: publicVisibility,
          requirements,
          senderName,
          recipientName,
          ...(model ? { model } : {}),
          ...(momentConfigUpdate !== undefined ? { momentConfig: momentConfigUpdate } : {})
        },
      })
      return NextResponse.json({ id: editedCardId, customUrl: customUrl }, { status: 200 })
    } else {
      // Generate a new ID for the edited card
      const newCardId = crypto.randomUUID()
      
      // For videos, use the r2Url directly without uploading SVG content
      // For images/SVG, upload the edited content if available
      let r2UrlImage: string;
      let finalEditedContent: string;

      if (interactiveDocument) {
        r2UrlImage = interactiveCardUrl(newCardId);
        finalEditedContent = JSON.stringify(interactiveDocument);
      } else if (isVideo(r2Url)) {
        // For videos: use the video URL directly and clear SVG content
        r2UrlImage = r2Url;
        finalEditedContent = ''; // Videos don't have SVG content, use empty string
      } else {
        // For images/SVG: upload edited content if available, otherwise use existing r2Url
        r2UrlImage = editedContent && body.shareOriginal !== true ? await uploadSvgToR2(editedContent, newCardId, createdAt) : r2Url;
        finalEditedContent = editedContent || '';
      }

      const editedCard = await prisma.editedCard.create({
        data: {
          id: newCardId,
          cardType,
          originalCardId,
          editedContent: finalEditedContent,
          spotifyTrackId,
          r2Url: r2UrlImage,
          userId,
          createdAt,
          customUrl,
          relationship,
          message,
          isPublic: publicVisibility,
          requirements,
          senderName,
          recipientName,
          model,
          ...(momentConfigUpdate !== undefined ? { momentConfig: momentConfigUpdate } : {})
        },
      })
      return NextResponse.json({ id: editedCard.id, customUrl: customUrl }, { status: 201 })
    }
  } catch (error) {
    console.error('Error saving edited card:', error)
    return NextResponse.json({ error: 'Failed to save edited card' }, { status: 500 })
  }
}

export async function GET(request: Request) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ cards: [], totalPages: 0 }, { status: 200 })
    }

    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const pageSize = parseInt(searchParams.get('pageSize') || '12')
    const skip = (page - 1) * pageSize

    const cards = await prisma.editedCard.findMany({
      where: {
        userId: session.user.id
      },
      orderBy: {
        createdAt: 'desc'
      },
      skip,
      take: pageSize,
      select: {
        id: true,
        originalCardId: true,
        cardType: true,
        model: true,
        relationship: true,
        recipientName: true,
        senderName: true,
        spotifyTrackId: true,
        r2Url: true,
        userId: true,
        customUrl: true,
        message: true,
        requirements: true,
        isPublic: true,
        deleted: true,
        createdAt: true,
        updatedAt: true,
      },
    })

    const total = await prisma.editedCard.count({
      where: {
        userId: session.user.id
      }
    })

    return NextResponse.json({
      cards,
      totalPages: Math.ceil(total / pageSize)
    })
  } catch (error) {
    console.error('Error fetching edited cards:', error)
    return NextResponse.json({ error: 'Failed to fetch edited cards' }, { status: 500 })
  }
}
