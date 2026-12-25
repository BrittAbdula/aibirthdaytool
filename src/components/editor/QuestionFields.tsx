'use client'

import { useState } from 'react'
import { parseMomentConfig, type MomentConfig } from '@/lib/moment-config'

/** The question as it is being written: the lines of the shy button stay plain text until it is saved. */
export interface Question extends Omit<MomentConfig, 'dodgePhrases'> {
  dodges: string
}

export const toQuestion = ({ dodgePhrases, ...config }: MomentConfig): Question => ({ ...config, dodges: dodgePhrases.join('\n') })

/** Null when something it needs has been left empty. */
export function fromQuestion({ dodges, ...config }: Question): MomentConfig | null {
  return parseMomentConfig({
    ...config,
    askText: config.askText.trim(),
    resolutionText: config.resolutionText.trim(),
    dodgePhrases: dodges.split('\n').map(line => line.trim().slice(0, 120)).filter(Boolean).slice(0, 8),
  })
}

interface QuestionFieldsProps {
  question: Question
  onChange: (question: Question) => void
  /** What the question can be written from. */
  context: { cardType: string; recipientName: string; message: string; context: string }
}

export default function QuestionFields({ question, onChange, context }: QuestionFieldsProps) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const personalize = async () => {
    setBusy(true)
    setNote('')
    try {
      const response = await fetch('/api/personalize-moment/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(context),
      })
      if (!response.ok) throw new Error('Personalization failed')
      const data = await response.json()
      const written = parseMomentConfig(data.momentConfig)
      if (written && data.personalized) onChange(toQuestion(written))
      setNote(data.personalized ? 'Written from your letter.' : 'Write your letter first, so there is something to go on.')
    } catch {
      setNote('That didn’t work. Your words are unchanged.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ed-question">
      <label>
        The question
        <input value={question.askText} maxLength={120} onChange={event => onChange({ ...question, askText: event.target.value })} className="ed-input" />
      </label>
      <label>
        What “{question.noLabel}” says as it runs away, one line at a time
        <textarea value={question.dodges} rows={4} onChange={event => onChange({ ...question, dodges: event.target.value })} className="ed-input" />
      </label>
      <label>
        After they say yes
        <input value={question.resolutionText} maxLength={160} onChange={event => onChange({ ...question, resolutionText: event.target.value })} className="ed-input" />
      </label>
      <button type="button" onClick={() => void personalize()} disabled={busy} className="ed-link">{busy ? 'Writing…' : 'Write it from my letter'}</button>
      <p role="status" className="ed-hint">{note}</p>
    </div>
  )
}
