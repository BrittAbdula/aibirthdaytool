import { letterParts } from '@/lib/envelope'
import './recipient.css'

interface RecipientMessageProps {
  message: string
  recipientName?: string | null
  senderName?: string | null
}

/** The sender's own words, on a sheet of paper that unfolds beside the card. */
export default function RecipientMessage({ message, recipientName, senderName }: RecipientMessageProps) {
  const { greeting, body, signature } = letterParts(message, recipientName, senderName)
  return (
    <article className="rc-letter" data-long={body.length > 280 || undefined}>
      {greeting && <p className="rc-greeting">{greeting}</p>}
      <p className="rc-body">{body}</p>
      {signature && <p className="rc-signature">{signature}</p>}
    </article>
  )
}
