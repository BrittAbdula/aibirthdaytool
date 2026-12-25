import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { Prisma } from '@prisma/client'
import { auth } from '@/auth'
import { isApology } from '@/lib/card-intent'
import { replyChoices } from '@/lib/card-replies'
import { z } from 'zod'
import { parseMomentConfig } from '@/lib/moment-config'

const requestSchema = z.object({
  cardId: z.string().min(1).max(128),
  answer: z.string().min(1).max(20),
  attempts: z.number().int().min(0).max(99).default(0),
})

// A recipient can reply without an account. The first answer wins, including concurrent requests.
export async function POST(request: Request) {
  try {
    const body = requestSchema.safeParse(await request.json().catch(() => null))
    if (!body.success) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
    }

    const { cardId, answer, attempts } = body.data

    const card = await prisma.editedCard.findFirst({
      where: {
        OR: [{ id: cardId }, { customUrl: cardId }],
        deleted: false,
      },
      select: { id: true, userId: true, cardType: true, originalCardId: true, momentConfig: true },
    })

    if (!card) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const ask = !isApology(card.cardType) && parseMomentConfig(card.momentConfig)?.type === 'will-you'
    const allowed = ask ? answer === 'yes' : card.userId && replyChoices(card.cardType).some(choice => choice.code === answer)
    if (!allowed) return NextResponse.json({ error: 'Reply unavailable' }, { status: 400 })
    if (card.userId && (await auth())?.user?.id === card.userId) {
      return NextResponse.json({ error: 'Only the recipient can reply.' }, { status: 403 })
    }

    const { count } = await prisma.editedCard.updateMany({
      where: { id: card.id, deleted: false, momentResponse: { equals: Prisma.AnyNull } },
      data: {
        momentResponse: {
          answer,
          attempts,
          answeredAt: new Date().toISOString(),
        },
      },
    })

    if (!count) return NextResponse.json({ ok: true, alreadyAnswered: true })
    if (ask) {
      try {
        await prisma.userAction.create({ data: { cardId: card.originalCardId, action: 'moment_answer' } })
      } catch (error) {
        console.error('Failed to record moment_answer action:', error)
      }
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Error recording moment response:', error)
    return NextResponse.json({ error: 'Failed to record response' }, { status: 500 })
  }
}
