'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Play } from 'lucide-react'
import InteractiveCard from './InteractiveCard'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './ui/dialog'
import { trackSample } from '@/lib/interactive-sample-events'
import type { InteractiveSample as Sample, SampleSurface } from '@/lib/interactive-samples'

export function SamplePlayer({ sample, surface, startActive = false, onDismiss }: { sample: Sample; surface: SampleSurface; startActive?: boolean; onDismiss?: () => void }) {
  const [active, setActive] = useState(startActive)
  const root = useRef<HTMLDivElement>(null)
  const revealed = useRef(false)
  const onInteraction = useCallback((event: string) => {
    if (event === 'reveal' && !revealed.current) {
      revealed.current = true
      trackSample(sample.id, surface, 'reveal')
    }
  }, [sample.id, surface])
  useEffect(() => {
    if (!root.current || startActive) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        trackSample(sample.id, surface, 'view')
        observer.disconnect()
      }
    }, { threshold: .25 })
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [sample.id, surface, startActive])
  return <div ref={root} data-sample={sample.id} className="w-full overflow-hidden rounded-xl" style={{ backgroundColor: sample.color }}>
    {active ? <InteractiveCard src={`/samples/interactive/${sample.id}.html`} title={`${sample.category}: ${sample.label}`} onInteraction={onInteraction} onDismiss={onDismiss} className={startActive ? 'h-[calc(100svh-160px)] max-h-[720px]' : 'h-[640px]'} /> :
      <button type="button" onClick={() => { trackSample(sample.id, surface, 'try'); setActive(true) }} className="group relative block w-full text-left focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-primary" aria-label={`Try ${sample.label}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/samples/interactive/${sample.id}.jpg`} alt={`${sample.category} card: ${sample.label}. Open to discover the surprise.`} width={360} height={640} loading="lazy" className="aspect-[9/16] w-full object-cover" />
        <span className="absolute inset-x-4 bottom-5 flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#202A3D] px-5 py-3 text-sm font-semibold text-white shadow-lg transition-transform group-hover:-translate-y-1 motion-reduce:transform-none"><Play size={16} fill="currentColor" /> Try this card</span>
      </button>}
  </div>
}

export function GeneratorSample({ sample, onChoose }: { sample: Sample; onChoose: () => void }) {
  const cover = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!cover.current) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { trackSample(sample.id, 'generator', 'view'); observer.disconnect() }
    }, { threshold: .5 })
    observer.observe(cover.current)
    return () => observer.disconnect()
  }, [sample.id])
  const choose = () => { trackSample(sample.id, 'generator', 'create'); onChoose(); setOpen(false) }
  return <div ref={cover}>
    <Dialog open={open} onOpenChange={value => { setOpen(value); if (value) trackSample(sample.id, 'generator', 'try') }}>
      <DialogTrigger asChild>
        <button type="button" className="flex w-full items-center gap-4 rounded-xl border border-[#E6D8CC] bg-[#FFFCF6] p-3 text-left transition-colors hover:bg-[#F7F0E5]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/samples/interactive/${sample.id}.jpg`} alt="" width={72} height={96} loading="lazy" className="h-24 w-[72px] rounded-md object-cover object-top" />
          <span><span className="block text-xs font-semibold uppercase tracking-widest text-[#6C5552]">A little inspiration</span><span className="mt-1 block font-serif text-xl text-[#202A3D]">{sample.label}</span><span className="mt-2 flex items-center gap-2 text-sm font-semibold text-primary">Try this card <ArrowUpRight size={16} /></span><span className="mt-1 block text-xs text-[#525B70]">Free preview · No card credits used</span></span>
        </button>
      </DialogTrigger>
      <DialogContent className="h-[100svh] max-h-[100svh] max-w-[480px] gap-2 overflow-y-auto rounded-none border-0 bg-[#FFFCF6] p-4 pt-6 sm:h-auto sm:rounded-2xl [&>button]:grid [&>button]:min-h-11 [&>button]:min-w-11 [&>button]:place-items-center [&>button]:opacity-100">
        <DialogTitle className="pr-12 font-serif text-xl">{sample.label}</DialogTitle>
        <DialogDescription className="text-sm text-[#525B70]">Try the surprise. Your card will be designed around your own story.</DialogDescription>
        {open && <SamplePlayer key={sample.id} sample={sample} surface="generator" startActive onDismiss={() => setOpen(false)} />}
        <button type="button" onClick={choose} className="min-h-11 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white">Create your own</button>
      </DialogContent>
    </Dialog>
  </div>
}
