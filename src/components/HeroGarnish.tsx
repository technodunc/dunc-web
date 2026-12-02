"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { asset } from "@/lib/storage";

type Item = {
  src: string;
  /** Position of the item's centre: dx in vw from the hero's centre, y in % of its height. */
  dx: number;
  y: number;
  /** Width in vw (scaled up on phones in CSS). */
  w: number;
  rot: number;
  /** Back items sit behind the can and are slightly out of focus. */
  back?: boolean;
  flip?: boolean;
};

// Fruit, leaves and ice cut out of each flavour's own product photo.
const SETS: Record<string, Item[]> = {
  "mint-mojito": [
    { src: "lime-half", dx: 16.5, y: 33, w: 14, rot: 14 },
    { src: "mint-leaves", dx: -15.5, y: 54, w: 14, rot: -14 },
    { src: "ice", dx: 13, y: 71, w: 6.5, rot: 18 },
    { src: "lime-wedge", dx: -17, y: 25, w: 9, rot: -28, back: true },
    { src: "lime-wedge", dx: 23, y: 60, w: 6, rot: 40, back: true, flip: true },
    { src: "mint-leaves", dx: 13.5, y: 17, w: 8, rot: 150, back: true },
  ],
  "passion-fruit": [
    { src: "pf-half", dx: 16.5, y: 35, w: 13.5, rot: -10 },
    { src: "pf-leaf2", dx: -15, y: 55, w: 11, rot: 18 },
    { src: "pf-ice", dx: 13, y: 71, w: 7, rot: -12 },
    { src: "pf-leaf", dx: -17, y: 26, w: 8, rot: -35, back: true },
    { src: "pf-half", dx: 23, y: 62, w: 6.5, rot: 35, back: true, flip: true },
    { src: "pf-leaf", dx: 13.5, y: 17, w: 6, rot: 120, back: true, flip: true },
  ],
  "spiced-jamun": [
    { src: "jm-cluster", dx: 17, y: 38, w: 15.5, rot: -6 },
    { src: "jm-leaves", dx: -15.5, y: 55, w: 12, rot: 10 },
    { src: "jm-left", dx: 13, y: 71, w: 6.5, rot: 20 },
    { src: "jm-half", dx: -17, y: 27, w: 8.5, rot: -18, back: true },
    { src: "jm-leaf", dx: 14, y: 18, w: 9.5, rot: 24, back: true },
    { src: "jm-half", dx: 23, y: 62, w: 5.5, rot: 50, back: true, flip: true },
  ],
};

/**
 * Garnishes that float around a 3D can: the home hero and each flavour page. On a flavour change the old set
 * tucks back in behind the can and the new set jumps out from it (GSAP).
 * They bob gently at rest and drift a little with the pointer.
 * Rendered twice by its parent: once behind the can, once in front.
 */
export function HeroGarnish({ slug, layer }: { slug: string; layer: "back" | "front" }) {
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const items = (s: string) =>
      Array.from(el.querySelectorAll<HTMLElement>(`[data-set="${s}"]`));
    // Travel from / to the can: the middle of the hero.
    const fromCan = (n: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const b = n.getBoundingClientRect();
      return {
        x: r.left + r.width / 2 - (b.left + b.width / 2),
        y: r.top + r.height * 0.5 - (b.top + b.height / 2),
      };
    };

    const prev = shown.current;
    shown.current = slug;
    const incoming = items(slug);

    if (reduced) {
      if (prev) gsap.set(items(prev), { autoAlpha: 0 });
      gsap.set(incoming, { autoAlpha: 1, scale: 1, x: 0, y: 0 });
      return;
    }

    if (prev && prev !== slug) {
      const outgoing = items(prev);
      gsap.killTweensOf(outgoing);
      gsap.to(outgoing, {
        x: (_, n) => fromCan(n as HTMLElement).x * 0.7,
        y: (_, n) => fromCan(n as HTMLElement).y * 0.7,
        scale: 0.2,
        rotation: "-=70",
        autoAlpha: 0,
        duration: 0.45,
        ease: "power3.in",
        stagger: 0.03,
        overwrite: true,
      });
    }

    // First paint waits for the page loader; later changes follow the wipe.
    const play = (delay: number) => {
      gsap.killTweensOf(incoming);
      gsap.set(incoming, { x: 0, y: 0, scale: 1, rotation: 0 }); // measure at rest
      incoming.forEach((n, i) => {
        const o = fromCan(n);
        gsap.fromTo(
          n,
          { x: o.x, y: o.y, scale: 0.15, rotation: -110, autoAlpha: 0 },
          {
            x: 0,
            y: 0,
            scale: 1,
            rotation: 0,
            autoAlpha: 1,
            duration: 1.25,
            delay: delay + i * 0.07,
            ease: "elastic.out(1, 0.62)",
          },
        );
      });
    };

    if (prev) {
      play(0.42);
      return;
    }
    let tries = 0;
    const wait = setInterval(() => {
      if (document.documentElement.dataset.ready || ++tries > 60) {
        clearInterval(wait);
        play(0.35);
      }
    }, 100);
    return () => clearInterval(wait);
  }, [slug]);

  // Drift with the pointer; front items move more than back ones.
  useEffect(() => {
    const el = root.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const depth = layer === "front" ? 26 : 12;
    const toX = gsap.quickTo(el, "x", { duration: 0.9, ease: "power3.out" });
    const toY = gsap.quickTo(el, "y", { duration: 0.9, ease: "power3.out" });
    const onMove = (e: PointerEvent) => {
      toX((e.clientX / window.innerWidth - 0.5) * -depth);
      toY((e.clientY / window.innerHeight - 0.5) * -depth);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [layer]);

  return (
    <div ref={root} className={`dunc-garnish dunc-garnish-${layer}`} aria-hidden>
      {Object.entries(SETS).map(([s, list]) =>
        list
          .filter((it) => !!it.back === (layer === "back"))
          .map((it, i) => (
            <div
              key={`${s}-${i}`}
              data-set={s}
              className="dunc-garnish-item"
              style={
                {
                  "--dx": it.dx,
                  "--y": it.y,
                  "--w": it.w,
                  visibility: "hidden",
                  opacity: 0,
                } as React.CSSProperties
              }
            >
              <div className="bob" style={{ "--i": i + (it.back ? 3 : 0) } as React.CSSProperties}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={asset(`garnish/${it.src}.webp`)}
                  alt=""
                  draggable={false}
                  loading={s === "mint-mojito" ? "eager" : "lazy"}
                  style={{
                    transform: `rotate(${it.rot}deg)${it.flip ? " scaleX(-1)" : ""}`,
                  }}
                />
              </div>
            </div>
          )),
      )}
    </div>
  );
}
