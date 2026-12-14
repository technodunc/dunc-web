"use client";

import { useEffect, useRef, useState } from "react";
import RotatingWords from "./annnimate/rotating-words";
import { asset } from "@/lib/storage";

// One photo per phrase, in public/moments (see CREDITS.md there).
// The first three phrases are the brand's own lines; the rest are in the
// same voice and need the brand's sign-off.
const MOMENTS = [
  { word: "the curious.", img: "curious", alt: "Tea poured from a patterned teapot into a cup" },
  { word: "flavour hunters.", img: "flavour-hunters", alt: "Sacks of bright ground spices at a market stall" },
  { word: "those who discover.", img: "discover", alt: "A quiet covered lane lined with market stalls" },
  { word: "quiet mornings.", img: "quiet-mornings", alt: "Hands in a white jumper holding a cup of tea" },
  { word: "long lunches.", img: "long-lunches", alt: "A picnic spread on the grass under a tree in blossom" },
  { word: "slow evenings.", img: "slow-evenings", alt: "Someone on a balcony watching the sun go down over hills" },
];

const WORDS = MOMENTS.map((m) => m.word);

/**
 * "DUNC is for …": the Annnimate Rotating Words wheel, turned by the scroll,
 * over a full-bleed photo that changes with the phrase in the middle.
 * Each photo ships as WebP in two crops: wide for desktop, tall for phones.
 */
export function WhoItsFor() {
  const stage = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  // The wheel marks its centre word on its nav dots (aria-current). The dots
  // are hidden here, but they are how we know which photo to show.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const read = () => {
      const dots = Array.from(el.querySelectorAll(".rw_dot"));
      const i = dots.findIndex((d) => d.getAttribute("aria-current") === "true");
      if (i >= 0) setActive(i);
    };
    const mo = new MutationObserver(read);
    mo.observe(el, { subtree: true, attributes: true, attributeFilter: ["aria-current"] });
    read();
    return () => mo.disconnect();
  }, []);

  return (
    <section
      className="dunc-words rw_page"
      aria-label="Who DUNC is for"
      data-nav-tone="light"
    >
      <div className="rw_track" data-anm-rw-track="">
        <div className="rw_stage" ref={stage}>
          <div className="dunc-words-photos" aria-hidden>
            {MOMENTS.map((m, i) => (
              <picture key={m.img} data-on={i === active}>
                <source media="(min-width: 768px)" srcSet={asset(`moments/${m.img}-1600.webp`)} type="image/webp" />
                <img
                  src={asset(`moments/${m.img}-800.webp`)}
                  alt={m.alt}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                />
              </picture>
            ))}
          </div>

          <div className="dunc-words-label">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-cream/80">
              A modern take on sparkling tea
            </p>
            <p className="display mt-3 text-[13vw] md:text-[6.5vw]">DUNC is for</p>
          </div>
          <RotatingWords
            words={WORDS}
            scrub
            spin={1.4}
            settle={0.15}
            step={20}
            start="top 75%"
            nav
            blur={6}
          />
        </div>
      </div>
    </section>
  );
}
