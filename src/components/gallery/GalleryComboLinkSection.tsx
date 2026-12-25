import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

interface GalleryComboLink {
  href: string
  title: string
  description: string
}

interface GalleryComboLinkSectionProps {
  title: string
  description: string
  links: GalleryComboLink[]
}

export default function GalleryComboLinkSection({
  title,
  description,
  links,
}: GalleryComboLinkSectionProps) {
  if (!links.length) {
    return null
  }

  return (
    <section className="mb-12">
      <h2 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-[#202A3D]">{title}</h2>
      <p className="mt-2 max-w-2xl leading-7 text-[#525B70]">{description}</p>

      <ul className="mt-6 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((link) => (
          <li key={link.href} className="border-t border-[#EBD3D4]">
            <Link href={link.href} className="group flex h-full items-start justify-between gap-4 py-4">
              <span>
                <h3 className="font-semibold text-[#202A3D] underline-offset-4 transition-colors group-hover:text-primary group-hover:underline">{link.title}</h3>
                <span className="mt-1 block text-sm leading-6 text-[#525B70]">{link.description}</span>
              </span>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
