import type { Metadata } from "next";
import Link from "next/link";
import { PanelCan } from "@/components/PanelCan";
import { TravelCan } from "@/components/TravelCan";
import { WhoItsFor } from "@/components/WhoItsFor";
import { VelocityMarquee } from "@/components/VelocityMarquee";
import ProcessRail from "@/components/annnimate/process-rail";
import { HeroSlider } from "@/components/HeroSlider";
import { ProductCard } from "@/components/ProductCard";
import { getProducts } from "@/lib/catalog";
import { faqs, steps } from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: "/", types: { "text/markdown": "/index.md" } },
};

const railSteps = steps.map((s, i) => ({
  num: String(i + 1).padStart(2, "0"),
  title: s.title,
  text: s.body,
  image: s.image,
  alt: s.alt,
}));

const marquee = [
  "Small batch",
  "Real brewed tea",
  "Under 4 g sugar a can",
  "Nothing artificial",
  "Brewed in India",
];


export default async function Home() {
  const products = await getProducts();
  return (
    <>
      {/* HERO: curtain slider */}
      <HeroSlider />

      {/* The 3D can that travels from the hero into the flavour panels */}
      <TravelCan />

      {/* MARQUEE: speed and direction follow the scroll */}
      <VelocityMarquee items={marquee} />

      {/* FLAVOURS: pinned horizontal scroll on desktop, swipe on phones */}
      {/* The plain wrapper matters: GSAP re-parents the pinned section into a
          spacer, and React must still find its own child here on unmount. */}
      <div id="flavours">
      <section data-hscroll className="overflow-hidden bg-cream">
        <div
          data-htrack
          className="flex snap-x snap-mandatory overflow-x-auto md:w-max md:snap-none md:overflow-visible"
        >
          <div
            data-panel
            className="flex h-[70svh] w-[85vw] shrink-0 snap-start flex-col justify-center px-6 md:h-screen md:w-[60vw] md:px-16"
          >
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-stone">
              The flavours
            </p>
            <h2 className="display mt-4 text-[19vw] md:text-[12vw]">
              Three cans.
              <br />
              <span className="text-gold">Three moods.</span>
            </h2>
            <p className="mt-6 font-serif text-xl italic">Keep scrolling →</p>
          </div>

          {products.map((p, i) => (
            <div
              key={p.slug}
              data-panel
              className="relative flex h-[70svh] w-[85vw] shrink-0 snap-start items-center overflow-hidden md:h-screen md:w-screen"
              style={{ background: p.colors.bg, color: p.colors.deep }}
            >
              <span className="display pointer-events-none absolute -bottom-[4vw] left-0 whitespace-nowrap text-[40vw] leading-none opacity-15 md:text-[31vw]">
                {p.name}
              </span>
              <div className="relative mx-auto grid w-full max-w-6xl items-center gap-6 px-6 md:grid-cols-2 md:gap-16 md:px-16">
                <div className="order-2 md:order-1">
                  <p className="display text-2xl opacity-70">0{i + 1} / 03</p>
                  <h3 className="display mt-2 text-7xl md:text-[8.5vw]">{p.name}</h3>
                  <p className="mt-3 font-serif text-2xl italic">{p.tagline}</p>
                  <p className="mt-4 hidden max-w-md text-lg md:block">{p.description}</p>
                  <ul className="mt-5 hidden flex-wrap gap-2 md:flex">
                    {p.tags.map((t) => (
                      <li
                        key={t}
                        className="rounded-full border-2 px-4 py-1.5 text-sm font-bold"
                        style={{ borderColor: p.colors.deep }}
                      >
                        {t}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={`/shop/${p.slug}`}
                    className="mt-6 inline-block rounded-full px-7 py-4 font-bold transition-transform hover:scale-105"
                    style={{ background: p.colors.deep, color: p.colors.soft }}
                  >
                    Meet {p.name}
                  </Link>
                </div>
                <div className="order-1 flex justify-center md:order-2">
                  <PanelCan p={p} start={-0.35 + i * 0.5} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
      </div>

      {/* HOW IT'S MADE: Annnimate Process Rail */}
      <section id="made" className="dunc-rail bg-ink text-cream" data-nav-tone="light">
        <div className="mx-auto max-w-6xl px-6 pt-24 md:pt-36">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold">
            How it&apos;s made · Kombucha 101
          </p>
          <h2 className="display mt-4 text-[24vw] md:text-[11vw]" data-reveal="lines">
            <span className="line">
              <span>
                Tea. Time. <span className="text-gold">Fizz.</span>
              </span>
            </span>
          </h2>
        </div>
        <ProcessRail steps={railSteps} scrub={0.6} beadSize={10} sticky stagger={0.08} />
      </section>

      {/* WHO IT'S FOR: scroll-turned word wheel over a photo per phrase */}
      <WhoItsFor />

      {/* SHOP TEASER */}
      <section className="px-4 pb-24 md:px-6 md:pb-36">
        <div className="mx-auto max-w-6xl">
          <div className="mb-10 flex items-end justify-between">
            <h2 className="display text-[14vw] md:text-[8.5vw]">Pick your mood.</h2>
            <Link href="/shop" className="hidden font-bold underline underline-offset-4 md:block">
              Shop all
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {products.map((p, i) => (
              <ProductCard key={p.slug} p={p} i={i} />
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="bg-paper px-6 py-24 md:py-36">
        <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1fr_1.4fr]">
          <h2 className="display text-[19vw] md:text-[8vw]">
            Some
            <br />
            answers.
          </h2>
          <div>
            {faqs.map((f) => (
              <details key={f.q} className="group border-t-2 border-ink py-6 last:border-b-2">
                <summary className="flex items-center justify-between gap-6 text-xl font-bold md:text-2xl">
                  {f.q}
                  <span className="plus display text-4xl text-gold transition-transform duration-300">
                    +
                  </span>
                </summary>
                <p className="mt-4 max-w-xl text-lg text-ink/70">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
