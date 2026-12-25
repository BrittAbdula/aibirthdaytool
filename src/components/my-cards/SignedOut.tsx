'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import LiveCard from '@/components/live-card/LiveCard'
import MailEnvelope from './MailEnvelope'
import './my-cards.css'

const EXAMPLES = [
  { cardType: 'thankyou', name: 'Oliver', reply: undefined },
  { cardType: 'birthday', name: 'Maya', reply: 'You remembered!' },
  { cardType: 'love', name: 'June', reply: undefined },
]

/** What the page is for, shown rather than described, to somebody who has not signed in. */
export default function SignedOut() {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const start = async () => {
    setState('busy')
    try {
      // Comes back to the same tab of the page.
      await signIn('google', { callbackUrl: window.location.href })
    } catch (error) {
      console.error('Login failed:', error)
      setState('failed')
    }
  }
  return (
    <main className="mc-out">
      <div>
        <h1 className="font-serif text-[2.6rem] font-semibold leading-[1.02] tracking-tight text-balance sm:text-6xl">See who wrote back</h1>
        <p className="mt-5 max-w-md text-lg leading-8 text-[#525B70]">
          Your cards are kept with the people they were for. Sign in to find a link again, read the replies, or make somebody another one.
        </p>
        <button type="button" onClick={() => void start()} disabled={state === 'busy'} className="mc-button mt-7">
          {state === 'busy' ? 'Opening Google…' : 'Sign in with Google'}
        </button>
        {state === 'failed' && <p role="alert" className="mt-3 text-[#A3203F]">Google sign-in didn’t open. Please try again.</p>}
      </div>
      <div className="mc-out-art" aria-hidden>
        {EXAMPLES.map(({ cardType, name, reply }) => (
          <MailEnvelope key={name} cardType={cardType} name={name} reply={reply}
            cards={[<LiveCard key={name} id={`out-${cardType}`} still cardType={cardType} recipientName={name} />]} />
        ))}
      </div>
    </main>
  )
}
