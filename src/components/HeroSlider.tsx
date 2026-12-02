"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import CurtainSlider from "./annnimate/curtain-slider";
import { Can3D } from "./Can3D";
import { HeroGarnish } from "./HeroGarnish";
import { useProducts } from "./CatalogProvider";
import { useTravel } from "@/lib/useTravel";

const AUTO = 6; // seconds per slide
const RESUME = 4; // the slider's pause after a manual change

// Home hero: the Annnimate Curtain Slider (src/components/annnimate) plays
// the flavour's colour backdrop, and one live 3D can sits on top and swaps
// its label with each slide. The product photos are too small to run
// full-bleed, so the backdrops are soft colour fields made from them.
// Fonts, sizes and offsets are overridden under .dunc-hero in globals.css.
export function HeroSlider() {
  const products = useProducts();
  const images = useMemo(
    () =>
      products.map((p) => ({
        src: p.heroImage,
        alt: "", // backdrop only; the can itself is the live 3D one on top
        title: p.name,
        label: p.tagline,
      })),
    [products],
  );
  const [index, setIndex] = useState(0);
  const p = products[index] ?? products[0];
  // On wide screens the hero's can is the travelling one (TravelCan); this
  // only marks where it rests and which label it should show.
  const travel = useTravel();
  // Stable identity: the slider rebuilds itself when onChange changes.
  const last = useRef(0);
  // Autoplay bar: `run` restarts the fill, `wait` is how long until the
  // next automatic slide. After a manual change the slider waits RESUME
  // seconds before its timer starts again, so the bar runs that much longer.
  const [bar, setBar] = useState({ run: 0, wait: AUTO });
  const onChange = useCallback(({ index: i }: { index: number }) => {
    const now = performance.now();
    const manual = last.current > 0 && now - last.current < (AUTO - 0.5) * 1000;
    last.current = now;
    setIndex(i);
    setBar((b) => ({ run: b.run + 1, wait: manual ? AUTO + RESUME : AUTO }));
  }, []);

  // Nothing published yet: no hero.
  if (!p) return null;

  return (
    <section className="dunc-hero intro relative bg-ink" data-nav-tone="light">
      <h1 className="sr-only">DUNC sparkling kombucha. Worth discovering.</h1>
      <CurtainSlider
        images={images}
        auto={AUTO}
        disable={undefined}
        onChange={onChange}
      />
      <HeroGarnish slug={p.slug} layer="back" />
      <div className="dunc-hero-can" data-can-slot="hero" data-slug={p.slug}>
        {travel === false && (
          <Can3D p={p} spin={0.4} start={-0.3} fallback={false} />
        )}
      </div>
      <HeroGarnish slug={p.slug} layer="front" />
      <div className="dunc-hero-cta fade">
        <Link
          href="/shop"
          className="rounded-full bg-cream px-6 py-3 text-sm font-bold text-ink transition hover:bg-gold"
        >
          Shop the cans
        </Link>
        <Link
          href={`/shop/${p.slug}`}
          className="rounded-full border-2 border-cream px-6 py-3 text-sm font-bold text-cream transition hover:bg-cream hover:text-ink"
        >
          Meet {p.name}
        </Link>
      </div>
      {(
        <div className="dunc-hero-bars" aria-hidden>
          {products.map((x, i) => (
            <span key={x.slug} className={i < index ? "is-done" : ""}>
              {i === index && (
                <i key={bar.run} style={{ animationDuration: `${bar.wait}s` }} />
              )}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
