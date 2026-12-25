import LiveCard from '@/components/live-card/LiveCard'
import { buildLiveCard, stageColor } from '@/lib/live-card'
import './studio.css'

/** What the static page ships before the form hydrates: the real card beside a quiet outline of the form. */
export default function StudioFallback({ cardType }: { cardType: string }) {
  const { palette } = buildLiveCard({ cardType })
  return (
    <div className="grid rounded-[26px] border border-[#F1D6DF] bg-white shadow-[0_30px_70px_-40px_rgba(32,42,61,.45)] [overflow:clip] lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
      <div className="p-5 sm:p-8 lg:px-10 lg:pt-9" aria-busy="true">
        <p className="sr-only" role="status">Loading the card maker</p>
        <div className="grid grid-cols-3 gap-2">{[0, 1, 2].map(step => <span key={step} className="h-1 rounded-full bg-[#F3E1E5]" />)}</div>
        <p className="mt-[54px] font-serif text-[1.7rem] font-semibold leading-tight text-[#202A3D] sm:text-4xl">Who is it for?</p>
        <p className="mt-2 hidden text-[15px] leading-6 text-[#525B70] sm:block">Start with their name and watch the card come to life.</p>
        <div className="mt-14 h-14 rounded-xl border border-[#EFDDE1]" />
        <div className="mt-14 flex flex-wrap gap-2">{[84, 92, 100, 78, 104, 116, 98, 88].map(width => <span key={width} className="h-11 rounded-full bg-[#FAF0F1]" style={{ width }} />)}</div>
      </div>
      <div className="studio-stage order-first border-b border-[#F1D6DF] lg:order-none lg:border-b-0 lg:border-l" style={{ '--stage': stageColor(palette) } as React.CSSProperties}>
        <div className="flex flex-col items-center px-5 py-4 lg:px-10 lg:py-10">
          <div className="studio-card w-[148px] sm:w-[240px] lg:w-[min(400px,calc((100svh-250px)*5/7))]"><LiveCard cardType={cardType} id="studio-static" /></div>
        </div>
      </div>
    </div>
  )
}
