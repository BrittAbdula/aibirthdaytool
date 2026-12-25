import { Suspense } from 'react'
import { Metadata } from 'next'
import { GalleryBrowser } from '@/components/gallery/GalleryBrowser'
import { GalleryBrowserSkeleton } from '@/components/gallery/GalleryBrowserSkeleton'
import GalleryHeader from '@/components/gallery/GalleryHeader'
import { getRecentCardsServer, type GalleryCardsResult } from '@/lib/cards'
import { GALLERY_PAGE_SIZE } from '@/lib/gallery-pagination'
import { toAbsoluteUrl } from '@/lib/seo'

const description =
  'Browse public card ideas by occasion and recipient, compare real examples, and open any card as a starting point for your own.'

export const metadata: Metadata = {
  title: 'Card Gallery Ideas | MewTruCard',
  description,
  alternates: {
    canonical: toAbsoluteUrl('/card-gallery/'),
  },
  openGraph: {
    title: 'Card Gallery Ideas | MewTruCard',
    description,
    type: 'website',
    url: toAbsoluteUrl('/card-gallery/'),
    images: [
      {
        url: 'https://mewtrucard.com/mewtrucard-generator.jpg',
        width: 1200,
        height: 630,
        alt: 'MewTruCard gallery preview',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Card Gallery Ideas | MewTruCard',
    description,
    images: ['https://mewtrucard.com/mewtrucard-generator.jpg'],
  },
}

export const dynamic = 'force-static'
export const revalidate = 300

export default async function CardGalleryPage() {
  let initialCards: GalleryCardsResult = { cards: [], hasMore: false, totalPages: 0 }

  try {
    initialCards = await getRecentCardsServer(1, GALLERY_PAGE_SIZE, null)
  } catch (error) {
    console.error('Failed to load the card gallery', error)
  }

  return (
    <main className="min-h-screen bg-warm-cream text-[#202A3D]">
      <GalleryHeader title="Card gallery">
        Public cards people made and shared. Browse by occasion or recipient, then open any card as a
        starting point for your own.
      </GalleryHeader>

      <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <Suspense fallback={<GalleryBrowserSkeleton />}>
          <GalleryBrowser initialTab="recent" initialCards={initialCards} scope={{ type: null, relationship: null }} />
        </Suspense>
      </div>
    </main>
  )
}
