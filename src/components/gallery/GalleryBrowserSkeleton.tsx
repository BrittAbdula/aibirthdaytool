import { GALLERY_GRID_CLASS, GallerySkeletonCard } from '@/components/gallery/GalleryCard'
import { PRIMARY_GALLERY_TYPES } from '@/lib/gallery-navigation'
import { GALLERY_PAGE_SIZE } from '@/lib/gallery-pagination'

export function GalleryBrowserSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading gallery">
      <div className="rack scrollbar-hide" aria-hidden>
        {Array.from({ length: PRIMARY_GALLERY_TYPES.length + 2 }, (_, index) => (
          <div key={index} className="rack-item"><span className="rack-card"><span className="rack-more" /></span>&nbsp;</div>
        ))}
      </div>
      <div className="shelf-bar" aria-hidden />
      <div className={GALLERY_GRID_CLASS}>
        {Array.from({ length: GALLERY_PAGE_SIZE }, (_, index) => <GallerySkeletonCard key={index} />)}
      </div>
    </div>
  )
}
