'use client'

import { useEffect, useId, useState } from 'react'
import { Check, Music } from 'lucide-react'
import SpotifyPlayer from '@/components/SpotifyPlayer'

export interface Song {
  id: string
  /** Empty when all we have is a link. */
  name?: string
  artist?: string
  imageUrl?: string | null
}

interface SongPickerProps {
  cardType: string
  song: Song | null
  onChange: (song: Song | null) => void
}

const TRACK_LINK = /(?:open\.spotify\.com\/(?:intl-[\w-]+\/)?(?:embed\/)?track\/|spotify:track:)([A-Za-z0-9]{22})/

function record(cardType: string, song: Song) {
  if (!song.name) return
  void fetch('/api/spotify/record-selection/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cardType, song }),
  }).catch(() => { /* Only used to suggest songs. */ })
}

/** Songs other people picked for this occasion, a search, or a link pasted from Spotify. */
export default function SongPicker({ cardType, song, onChange }: SongPickerProps) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [popular, setPopular] = useState<Song[]>([])
  const [found, setFound] = useState<Song[]>([])
  const [note, setNote] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/spotify/popular/?cardType=${encodeURIComponent(cardType)}`, { signal: controller.signal })
      .then(response => response.ok ? response.json() : [])
      .then((rows: { spotifyId: string; name: string; artist: string; imageUrl: string | null }[]) => {
        // Rows without a cover never came from Spotify; some of their ids play another song or none.
        setPopular(rows.filter(row => row.imageUrl).slice(0, 5).map(row => ({ id: row.spotifyId, name: row.name, artist: row.artist, imageUrl: row.imageUrl })))
      })
      .catch(() => { /* The search still works without suggestions. */ })
    return () => controller.abort()
  }, [cardType])

  useEffect(() => {
    const text = query.trim()
    setFound([])
    setNote('')
    if (text.length < 2 || TRACK_LINK.test(text)) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setNote('Looking…')
      try {
        const response = await fetch(`/api/spotify/search/?q=${encodeURIComponent(text)}`, { signal: controller.signal })
        if (!response.ok) throw new Error('Search failed')
        const songs: Song[] = await response.json()
        setFound(songs.slice(0, 6))
        setNote(songs.length ? '' : 'Nothing found. Try adding the artist.')
      } catch {
        if (!controller.signal.aborted) setNote('Song search isn’t working right now. You can paste a link to the song from Spotify instead.')
      }
    }, 450)
    return () => { clearTimeout(timer); controller.abort() }
  }, [query])

  const pick = (choice: Song) => {
    record(cardType, choice)
    setQuery('')
    onChange(choice)
  }

  if (song) return (
    <div className="ed-song">
      <SpotifyPlayer trackId={song.id} />
      <button type="button" onClick={() => onChange(null)} className="ed-link">Choose another song</button>
    </div>
  )

  const list = query.trim().length >= 2 ? found : popular
  return (
    <div className="ed-song">
      <label htmlFor={id} className="sr-only">Search for a song, or paste a Spotify link</label>
      <input id={id} type="search" value={query} placeholder="Search, or paste a Spotify link" autoComplete="off" className="ed-input"
        onChange={event => {
          const link = TRACK_LINK.exec(event.target.value)
          if (link) pick({ id: link[1] })
          else setQuery(event.target.value)
        }} />
      <p role="status" className="ed-hint">{note || (list.length && list === popular ? 'Often picked for this kind of card:' : '')}</p>
      {list.length > 0 && (
        <ul>
          {list.map(choice => (
            <li key={choice.id}>
              <button type="button" onClick={() => pick(choice)}>
                {/* Album covers are 64px files on Spotify's own servers. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {choice.imageUrl ? <img src={choice.imageUrl} alt="" width={40} height={40} loading="lazy" /> : <Music size={18} aria-hidden />}
                <span><b>{choice.name}</b>{choice.artist}</span>
                <Check size={17} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
