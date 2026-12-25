import type { ReactNode } from 'react'

interface GalleryHeaderProps {
  title: string
  /** One or two sentences about what is on the shelves. */
  children: ReactNode
  actions?: ReactNode
}

/** Shared top of every gallery page: short, so the cards start above the fold. */
export default function GalleryHeader({ title, children, actions }: GalleryHeaderProps) {
  return (
    <header className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8 lg:pt-12">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:items-end lg:gap-12">
        <h1 className="font-serif text-[2.6rem] font-semibold leading-[1.02] tracking-tight text-balance sm:text-6xl">{title}</h1>
        <div>
          <p className="text-base leading-7 text-[#525B70]">{children}</p>
          {actions && <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">{actions}</div>}
        </div>
      </div>
    </header>
  )
}
