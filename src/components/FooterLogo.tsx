"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { asset } from "@/lib/storage";

// Fruit cut-outs around the wordmark. Positions are % of the logo block;
// `speed` is how far each drifts as the footer scrolls into view.
const garnish = [
  { src: "lime-half", cls: "left-[1%] top-[2%] w-[19%] md:w-[13%]", rot: -14, speed: -45 },
  { src: "pf-half", cls: "right-[3%] top-[-6%] w-[17%] md:w-[12%]", rot: 16, speed: -70 },
  { src: "jm-cluster", cls: "right-[14%] bottom-[2%] w-[22%] md:w-[15%]", rot: -8, speed: -30 },
  { src: "mint-leaves", cls: "left-[20%] bottom-[-4%] w-[20%] md:w-[13%]", rot: 12, speed: -55 },
  { src: "pf-leaf", cls: "left-[46%] top-[-10%] w-[9%] md:w-[6%]", rot: 40, speed: -85 },
];

// The logo file has a transparent background, so it works as a mask as is.
const MASK = "url(/dunc-logo.svg)";

/**
 * The big footer wordmark, made to be played with:
 *  - move the pointer over it and the three flavour colours follow the
 *    cursor through the letters, while the logo tilts toward it;
 *  - click or tap it and the fruit bursts outward and springs back.
 */
export function FooterLogo() {
  const root = useRef<HTMLButtonElement>(null);
  const glow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    const g = glow.current;
    if (!el || !g) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const rx = gsap.quickTo(el, "rotationX", { duration: 0.6, ease: "power3.out" });
    const ry = gsap.quickTo(el, "rotationY", { duration: 0.6, ease: "power3.out" });
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      g.style.setProperty("--mx", `${x * 100}%`);
      g.style.setProperty("--my", `${y * 100}%`);
      g.style.opacity = "1";
      ry((x - 0.5) * 16);
      rx((0.5 - y) * 12);
    };
    const leave = () => {
      g.style.opacity = "0";
      rx(0);
      ry(0);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);

  const burst = () => {
    const el = root.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = el.getBoundingClientRect();
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    const items = Array.from(
      el.parentElement!.querySelectorAll<HTMLElement>("[data-burst]"),
    );
    items.forEach((n, i) => {
      const r = n.getBoundingClientRect();
      const dx = r.left + r.width / 2 - cx;
      const dy = r.top + r.height / 2 - cy;
      const len = Math.hypot(dx, dy) || 1;
      gsap
        .timeline({ overwrite: true })
        .to(n, {
          x: (dx / len) * 150,
          y: (dy / len) * 110,
          rotation: i % 2 ? 200 : -200,
          duration: 0.35,
          ease: "power2.out",
        })
        .to(n, { x: 0, y: 0, rotation: 0, duration: 1.3, ease: "elastic.out(1, 0.45)" });
    });
    gsap.fromTo(
      el,
      { scale: 0.93 },
      { scale: 1, duration: 1, ease: "elastic.out(1, 0.4)" },
    );
  };

  const layer = {
    maskImage: MASK,
    WebkitMaskImage: MASK,
    maskSize: "100% 100%",
    WebkitMaskSize: "100% 100%",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
  } as const;

  return (
    <div className="relative [perspective:900px]" data-parallax-root>
      <div data-parallax="-22">
        <button
          ref={root}
          type="button"
          onClick={burst}
          aria-label="DUNC. Click to make the fruit jump."
          title="Go on, give it a tap"
          className="relative block aspect-[320/108] w-full will-change-transform focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-gold"
          style={{ transformStyle: "preserve-3d" }}
        >
          {/* The wordmark in cream */}
          <span className="absolute inset-0 bg-cream" style={layer} aria-hidden />
          {/* The flavour colours, following the pointer through the letters */}
          <span
            ref={glow}
            aria-hidden
            className="absolute inset-0 opacity-0 transition-opacity duration-500"
            style={{
              ...layer,
              background:
                "radial-gradient(circle at var(--mx, 50%) var(--my, 50%), #b9d532 0%, #f28a1e 20%, #b07ad6 38%, rgba(245,239,230,0) 58%)",
            }}
          />
        </button>
      </div>

      {garnish.map((g, i) => (
        <div
          key={g.src}
          className={`pointer-events-none absolute ${g.cls}`}
          data-parallax={g.speed}
          aria-hidden
        >
          <div data-burst>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={asset(`garnish/${g.src}.webp`)}
              alt=""
              loading="lazy"
              className="bob w-full drop-shadow-[0_18px_22px_rgba(0,0,0,0.45)]"
              style={{ rotate: `${g.rot}deg`, "--i": i } as React.CSSProperties}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
