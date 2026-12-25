import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { WarmButton } from "@/components/ui/warm-button";
import SurpriseTheater from "@/components/viral/SurpriseTheater";
import CardStudioDemo from "@/components/home/CardStudioDemo";
import HeroStudio from "@/components/home/HeroStudio";
import LiveCard from "@/components/live-card/LiveCard";
import Image from "next/image";
import { PaperGrain } from "@/components/home/card-art";
import JsonLd from "@/components/JsonLd";
import { buildFaqSchema, buildItemListSchema, type SeoFaq } from "@/lib/seo";
import {
  BROWSE_INTENT_LINKS,
  PRIMARY_CREATION_PATHS,
} from "@/lib/experience-config";

export const metadata: Metadata = {
  title: "AI Greeting Card Generator & Birthday Card Maker | MewTruCard",
  description:
    "Create free online birthday cards and AI greeting cards, then share them by link or download. Explore birthday, valentine, sorry, anniversary, and more on MewTruCard.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "https://mewtrucard.com/",
    title: "AI Greeting Card Generator & Birthday Card Maker | MewTruCard",
    description:
      "Create birthday cards, valentine cards, apology cards, and shareable greeting card links with AI.",
    images: [
      {
        url: "https://mewtrucard.com/og-cover.jpg",
        width: 1200,
        height: 630,
        alt: "MewTruCard Preview",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    creator: "@MewTruCard",
    title: "AI Greeting Card Generator & Birthday Card Maker | MewTruCard",
    description:
      "Create birthday cards online with AI, share them by link, and explore valentine, apology, and celebration ideas.",
    images: ["https://mewtrucard.com/og-cover.jpg"],
  },
};

export const revalidate = 300;

export default function Home() {
  const homeEntryLinks = [
    ...PRIMARY_CREATION_PATHS.map((path) => ({
      href: path.href,
      label: `${path.label} card maker`,
      description: path.description,
    })),
    ...BROWSE_INTENT_LINKS,
  ];

  return (
    <main className="min-h-screen overflow-x-hidden bg-warm-cream text-[#202A3D]">
      <JsonLd data={buildFaqSchema(homeFaqs)} />
      <JsonLd
        data={buildItemListSchema("MewTruCard main entry points", homeEntryLinks)}
      />

      {/* ————— Hero ————— */}
      <section className="relative border-b border-[#F1D6DF]/70 bg-[#FFF8F6]">
        <PaperGrain id="grain-hero-bg" className="absolute inset-0 opacity-[0.16]" />
        <HeroStudio after={
          <>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-primary">
              <Link className="underline underline-offset-4" href="/quick/">Quick card, no sign-in</Link>
              <Link className="underline underline-offset-4" href="/birthday/?format=interactive#card-maker">Interactive surprise</Link>
              <Link className="underline underline-offset-4" href="/card-gallery/">Browse the gallery</Link>
            </div>
          </>
        }>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary sm:text-sm">
            The greeting card studio
          </p>
          <h1 className="mt-4 max-w-3xl font-serif text-[2.5rem] font-semibold leading-[1.04] tracking-[-0.025em] text-[#202A3D] sm:text-[3.75rem] lg:text-[4.4rem]">
            Make them
            <br />
            a birthday card{" "}
            <em className="font-light italic text-primary">worth keeping.</em>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-[#47536B] sm:text-lg sm:leading-8">
            Tell us who it&rsquo;s for and what you want them to feel.
            MewTruCard designs the card around your words. Then you send it
            as a link, a download, or a little surprise page.
          </p>
        </HeroStudio>
      </section>

      {/* ————— The core demo: three questions become a card ————— */}
      <section className="bg-white py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <CardStudioDemo />
        </div>
      </section>

      {/* ————— Occasions as the house collection ————— */}
      <section className="relative border-y border-[#F1D6DF]/70 bg-warm-cream py-20">
        <PaperGrain id="grain-desk-bg" className="absolute inset-0 opacity-[0.16]" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="font-serif text-4xl font-semibold leading-tight text-[#202A3D] sm:text-5xl [text-wrap:balance]">
              What are you celebrating?
            </h2>
            <p className="mt-4 text-base leading-7 text-[#525B70] sm:text-lg">
              A few ideas to spark your own. Pick the moment — we design around
              your words and the person you’re celebrating.
            </p>
          </div>

          <ul className="-mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-6 pt-3 scrollbar-hide sm:mx-auto sm:grid sm:max-w-5xl sm:grid-cols-3 sm:gap-x-10 sm:gap-y-12 sm:overflow-visible sm:px-0">
            {HOUSE_CARDS.map(({ href, label, tilt, ...card }, index) => (
              <li key={label} className="w-[62vw] max-w-[250px] shrink-0 snap-center sm:w-auto sm:max-w-none">
                <Link href={href} className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-8">
                  <div className="transition-transform duration-500 ease-out group-hover:!rotate-0 group-hover:-translate-y-2" style={{ rotate: `${tilt}deg` }}>
                    <LiveCard id={`house-${index}`} {...card} />
                  </div>
                  <p className="mt-5 text-center font-hand text-2xl text-[#525B70] transition-colors group-hover:text-primary">{label}</p>
                </Link>
              </li>
            ))}
          </ul>

          <p className="mt-6 text-center text-sm leading-6 text-[#76819A]">
            Also valentine, thank-you, wedding, and more —{" "}
            <Link
              href="/cards/"
              className="font-semibold text-primary underline decoration-primary/30 underline-offset-4 transition-colors hover:decoration-primary"
            >
              browse every occasion
            </Link>
            .
          </p>
        </div>
      </section>

      {/* ————— Surprise links: the theatrical peak ————— */}
      <section className="bg-[#202A3D] py-24 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SurpriseTheater />
        </div>
      </section>

      {/* ————— FAQ: the small print ————— */}
      <section className="bg-white py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="rounded-2xl border border-[#EADFD6] bg-[#FFF8F6] px-6 py-8 sm:px-10">
            <h2 className="text-center font-serif text-3xl font-semibold text-[#202A3D]">
              Good to know
            </h2>
            <div className="mt-6">
              <FAQ />
            </div>
          </div>
        </div>
      </section>

      {/* ————— The send-off ————— */}
      <section className="relative border-t border-[#F1D6DF]/70 bg-[#FFF8F6]">
        <PaperGrain id="grain-sendoff-bg" className="absolute inset-0 opacity-[0.16]" />
        <div className="relative mx-auto max-w-2xl px-4 py-24 text-center sm:px-6 sm:py-28">
          <Image
            src="/props/sealed-envelope.jpg"
            alt="A sealed blush envelope with a raspberry wax seal"
            width={820}
            height={615}
            className="mtc-bob-slow mx-auto w-56 mix-blend-multiply sm:w-64"
          />
          <h2 className="mt-10 font-serif text-3xl font-semibold leading-tight text-[#202A3D] sm:text-5xl [text-wrap:balance]">
            Someone&rsquo;s about to{" "}
            <span className="whitespace-nowrap">keep this one.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-md font-serif text-base italic leading-7 text-[#525B70] sm:text-lg">
            The best card isn&rsquo;t the prettiest one — it&rsquo;s the one
            that sounds like you.
          </p>
          <div className="mt-8 flex justify-center">
            <Link href="/birthday/">
              <WarmButton size="lg">
                Start their card
                <ArrowRight className="ml-2 h-5 w-5" />
              </WarmButton>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

/* ————— The house collection: each one is drawn by the same live card the
   maker uses, so what people see here is what their first keystroke does. ————— */
const HOUSE_CARDS = [
  { href: "/birthday/", label: "Birthday", tilt: -1.5, cardType: "birthday", recipientName: "Alex", age: 30, goal: "surprise", message: "Brilliant, actually.", signed: "the whole crew" },
  { href: "/valentine/", label: "Love & Valentine", tilt: 1, cardType: "valentine", recipientName: "June", message: "All my heart, always.", signed: "Theo" },
  { href: "/sorry/", label: "Sorry", tilt: -1, cardType: "sorry", recipientName: "Jo", message: "I was wrong, and worse, slow to say so.", signed: "Sam" },
  { href: "/thankyou/", label: "Thank you", tilt: 1.5, cardType: "thankyou", recipientName: "Ruth", goal: "fun", message: "Thank you for showing up. Every single time.", signed: "M" },
  { href: "/anniversary/", label: "Anniversary", tilt: -1, cardType: "anniversary", recipientName: "Ana & Leo", yearsTogether: 10, message: "Still us.", signed: "Leo" },
  { href: "/congratulations/", label: "Congratulations", tilt: 1.2, cardType: "congratulations", recipientName: "Amara", message: "We always knew. We are still crying.", signed: "Mum & Dad" },
];

const homeFaqs: SeoFaq[] = [
  {
    question: "What is MewTruCard best for right now?",
    answer:
      "MewTruCard works best as a fast AI birthday card maker with additional paths for valentine, apology, anniversary, thank-you, and celebration cards.",
  },
  {
    question: "Do I need to sign in before creating a card?",
    answer:
      "Yes. The current product flow requires sign-in before generation so you can save cards, reopen edits, and send shareable links from your account.",
  },
  {
    question: "Can I create cards on my phone?",
    answer:
      "Yes. The main generator flow, editing screens, and share links are mobile-friendly, so you can create and send cards directly from your phone browser.",
  },
  {
    question: "How do I share my card?",
    answer:
      "After generation and editing, you can download the card as an image or copy a unique link to send through WhatsApp, Messenger, email, or other social channels.",
  },
  {
    question: "What are surprise links?",
    answer:
      "They are shareable reveal pages for playful asks and special moments. Each surprise link can lead back into the relevant MewTruCard card flow.",
  },
];

function FAQ() {
  return (
    <Accordion type="single" collapsible className="border-t border-[#EADFD6]">
      {homeFaqs.map((faq, idx) => (
        <AccordionItem
          key={idx}
          value={`question-${idx}`}
          className="border-b border-[#EADFD6]"
        >
          <AccordionTrigger className="py-4 text-left text-base font-semibold text-[#202A3D] hover:no-underline hover:text-primary">
            {faq.question}
          </AccordionTrigger>
          <AccordionContent className="leading-7 text-[#6B7280]">
            {faq.answer}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
