'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { SamplePlayer } from '@/components/InteractiveSample'
import { INTERACTIVE_SAMPLES } from '@/lib/interactive-samples'
import { trackSample } from '@/lib/interactive-sample-events'
import { cn } from '@/lib/utils'

export default function CardStudioDemo() {
  const [selected, setSelected] = useState(0)
  const sample = INTERACTIVE_SAMPLES[selected]
  return <div className="grid items-center gap-10 lg:grid-cols-[1fr_0.85fr] lg:gap-20" data-testid="interactive-showcase">
    <div>
      <p className="text-xs font-semibold uppercase tracking-[.22em] text-primary">A card they can feel</p>
      <h2 className="mt-4 max-w-lg font-serif text-4xl font-semibold leading-[1.08] text-[#202A3D] sm:text-5xl">A little touch.<br />A lovely surprise.</h2>
      <p className="mt-5 max-w-md text-base leading-7 text-[#525B70]">Real cards made from a few personal details. Pick one, tap the illustration, and see what unfolds.</p>
      <div className="mt-8 divide-y divide-[#E6D8CC] border-y border-[#E6D8CC]" aria-label="Choose a sample">
        {INTERACTIVE_SAMPLES.slice(0, 3).map((item, index) => <button key={item.id} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)} className={cn('group flex min-h-24 w-full items-center gap-4 py-4 text-left transition-colors', selected === index ? 'text-[#202A3D]' : 'text-[#525B70] hover:text-[#202A3D]')}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/samples/interactive/${item.id}.jpg`} alt="" width={46} height={64} loading="lazy" className={cn('h-16 w-[46px] rounded-sm object-cover object-top transition-transform motion-reduce:transform-none', selected === index ? '-rotate-3 shadow-md' : 'group-hover:-rotate-3')} />
          <span className="flex-1"><span className="block text-xs font-semibold uppercase tracking-widest text-[#6C5552]">{item.category}</span><span className="mt-1 block font-serif text-xl">{item.label}</span><span className="mt-1 block text-sm">{item.note}</span></span>
          <ArrowRight size={20} className={cn('transition-opacity', selected === index ? 'opacity-100' : 'opacity-25')} />
        </button>)}
      </div>
      <Link href={`/${sample.occasion}/?format=interactive&sample=${sample.id}&source=homepage#card-maker`} onClick={() => trackSample(sample.id, 'homepage', 'create')} className="mt-7 inline-flex min-h-12 items-center gap-3 rounded-full bg-primary px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#8C2247]">Create your own <ArrowRight size={17} /></Link>
      <p className="mt-3 text-xs leading-5 text-[#525B70]">Free to preview. Your words inspire an original design.</p>
    </div>
    <div className="mx-auto w-full max-w-[360px]">
      <div className="mb-3 flex items-center justify-between text-xs text-[#525B70]"><span>Interactive · {sample.category}</span><span>Try the surprise ↓</span></div>
      <div className="rounded-xl shadow-[0_18px_50px_-22px_rgba(54,39,30,0.35)]"><SamplePlayer key={sample.id} sample={sample} surface="homepage" /></div>
    </div>
  </div>
}
