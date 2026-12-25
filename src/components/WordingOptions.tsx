'use client'

import { useState } from 'react'
import { Button } from './ui/button'

interface WordingOptionsProps {
  context: { part: 'surprise' | 'message'; cardType: string; message?: string; relationship?: string; detail?: string; goal?: string; language?: string }
  onChoose: (text: string) => void
}

export default function WordingOptions({ context, onChoose }: WordingOptionsProps) {
  const [choices, setChoices] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function suggest() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/card-wording/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(context),
      })
      const result = await response.json()
      if (response.ok) setChoices(result.options)
      else setError(result.error)
    } catch {
      setError('Suggestions unavailable. Your words are unchanged.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="space-y-2">
    <Button disabled={busy} type="button" variant="outline" onClick={suggest}>
      {busy ? 'Finding the words…' : context.part === 'surprise' ? 'Suggest three endings' : 'Suggest three messages'}
    </Button>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {choices.map((choice, index) => (
      <button key={index} type="button" onClick={() => { onChoose(choice); setChoices([]) }}
        className="block w-full rounded-lg border border-pink-100 bg-white p-3 text-left text-sm hover:border-primary">
        {choice}
      </button>
    ))}
  </div>
}
