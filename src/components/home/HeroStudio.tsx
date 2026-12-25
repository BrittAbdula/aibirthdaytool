'use client'

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import LiveCard from '@/components/live-card/LiveCard'
import { Swatch, chipClass } from '@/components/generator/ChipChoice'
import { WarmButton } from '@/components/ui/warm-button'
import { buildLiveCard } from '@/lib/live-card'
import { saveStudioDraft } from '@/lib/studio-draft'

const OCCASIONS = [
  { type: 'birthday', label: 'Birthday', name: 'Maya', signed: 'Nadia', message: 'Save me the corner piece. I mean it this time.', age: 28 },
  { type: 'love', label: 'Love', name: 'June', signed: 'Theo', message: 'I want the ordinary Tuesdays with you.' },
  { type: 'thankyou', label: 'Thank you', name: 'Oliver', signed: 'Class 4B', message: 'You stayed late every Thursday so I could finally get it.' },
  { type: 'sorry', label: 'Sorry', name: 'Priya', signed: 'Sam', message: 'I should have listened instead of explaining.' },
]

/** The headline, a name field, and the card it draws. Until someone types, it demonstrates itself. */
export default function HeroStudio({ children, after }: { children: ReactNode; after: ReactNode }) {
  const router = useRouter()
  const root = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState(0)
  const [typed, setTyped] = useState('')
  const [paused, setPaused] = useState(false)
  const [letters, setLetters] = useState(OCCASIONS[0].name.length)
  const occasion = OCCASIONS[selected]
  const name = typed.trim()

  useEffect(() => {
    if (paused || !root.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let visible = false
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting })
    observer.observe(root.current)
    let index = 0
    let count = OCCASIONS[0].name.length
    let hold = 22
    const timer = setInterval(() => {
      if (!visible || document.hidden) return
      if (count < OCCASIONS[index].name.length) { count += 1; setLetters(count); return }
      if (hold > 0) { hold -= 1; return }
      index = (index + 1) % OCCASIONS.length
      count = 1
      hold = 22
      setSelected(index)
      setLetters(count)
    }, 190)
    return () => { clearInterval(timer); observer.disconnect() }
  }, [paused])

  // Hold still as soon as someone reaches for the form, so the button goes where the chips say.
  const pause = () => { setPaused(true); setLetters(occasion.name.length) }
  const choose = (index: number) => { setPaused(true); setSelected(index); setLetters(OCCASIONS[index].name.length) }
  const start = (event: FormEvent) => {
    event.preventDefault()
    if (name) saveStudioDraft(name)
    router.push(`/${occasion.type}/#card-maker`)
  }

  return (
    <div ref={root} className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-x-16 gap-y-6 px-4 pb-10 pt-6 sm:gap-y-10 sm:px-6 sm:py-14 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,.88fr)] lg:px-8 lg:py-16">
      <div className="min-w-0 max-w-2xl">
        {children}
        <form onSubmit={start} onPointerEnter={pause} onFocusCapture={pause} className="mt-7 max-w-xl">
          <div role="group" aria-label="Occasion" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 scrollbar-hide sm:mx-0 sm:flex-wrap sm:px-0">
            {OCCASIONS.map((item, index) => {
              const { bg, base, accents } = buildLiveCard({ cardType: item.type }).palette
              return <button key={item.type} type="button" aria-pressed={index === selected} onClick={() => choose(index)} className={`${chipClass(index === selected)} shrink-0`}>
                <Swatch colors={[bg, bg === base ? accents[0] : base]} />{item.label}
              </button>
            })}
          </div>
          <div className="mt-3 flex flex-col gap-2 rounded-[22px] bg-white p-2 shadow-[0_18px_44px_-22px_rgba(32,42,61,.45)] ring-1 ring-[#EFD9DE] focus-within:ring-2 focus-within:ring-primary sm:flex-row sm:rounded-full">
            <label htmlFor="hero-name" className="sr-only">Who is the card for?</label>
            <input id="hero-name" value={typed} maxLength={60} autoComplete="off" placeholder="Who is it for? Type their name"
              onChange={event => setTyped(event.target.value)}
              className="h-12 min-w-0 rounded-full sm:flex-1 bg-transparent px-5 font-serif text-lg text-[#202A3D] outline-none placeholder:text-[#746B76]" />
            <WarmButton type="submit" className="h-12 px-6 text-base">
              {name && name.length <= 9 ? `Make ${name}’s card` : 'Create with AI'}<ArrowRight className="ml-2 h-5 w-5" />
            </WarmButton>
          </div>
        </form>
        {after}
      </div>

      <div className="order-first mx-auto w-[160px] sm:w-[300px] lg:order-none lg:w-full lg:max-w-[420px]">
        <div className="hero-card">
          <LiveCard id="hero" playful cardType={occasion.type} recipientName={name || occasion.name.slice(0, letters)}
            signed={name ? undefined : occasion.signed} message={name ? undefined : occasion.message} age={name ? undefined : occasion.age} />
        </div>
      </div>
    </div>
  )
}
