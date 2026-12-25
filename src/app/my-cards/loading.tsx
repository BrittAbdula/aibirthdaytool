import GalleryHeader from '@/components/gallery/GalleryHeader'
import { GallerySkeletonCard } from '@/components/gallery/GalleryCard'

/** The shelves appear at once; the cards follow when the database answers. */
export default function Loading() {
  return (
    <main className="min-h-screen bg-[#FFF8F6] text-[#202A3D]">
      <GalleryHeader title="My cards">Getting your cards…</GalleryHeader>
      <div className="mx-auto max-w-7xl px-4 pb-28 pt-12 sm:px-6 lg:px-8">
        <div className="shelf">{Array.from({ length: 8 }, (_, index) => <GallerySkeletonCard key={index} />)}</div>
      </div>
    </main>
  )
}
