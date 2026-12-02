"use client";

import { useEffect, useRef } from "react";

const BASE = 70; // px per second when the page is still
const BOOST = 0.9; // extra px/s per px/s of scroll speed
const MAX_BOOST = 2600;

/**
 * A marquee that listens to the scroll. It drifts slowly on its own, runs
 * faster the faster you scroll, leans into the motion, and changes direction
 * when you scroll the other way.
 */
export function VelocityMarquee({ items }: { items: string[] }) {
  const track = useRef<HTMLDivElement>(null);
  const lean = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = track.current;
    const skew = lean.current;
    if (!el || !skew) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let x = 0;
    let v = 0; // smoothed scroll speed, px/s
    let dir = -1;
    let lastY = window.scrollY;
    let lastT = performance.now();
    let raf = 0;
    let visible = true;

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(el);

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastT) / 1000) || 0.016;
      lastT = now;
      const y = window.scrollY;
      const raw = (y - lastY) / dt;
      lastY = y;
      if (!visible) return;
      v += (raw - v) * 0.12;
      if (Math.abs(raw) > 5) dir = raw > 0 ? -1 : 1;
      const speed = BASE + Math.min(Math.abs(v) * BOOST, MAX_BOOST);
      const half = el.scrollWidth / 2;
      x += dir * speed * dt;
      x = (((x % half) + half) % half) - half; // loop within one copy
      el.style.transform = `translate3d(${x}px,0,0)`;
      const tilt = Math.max(-9, Math.min(9, v * -0.004));
      skew.style.transform = `skewX(${tilt}deg)`;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, []);

  return (
    <div
      className="overflow-hidden bg-ink py-5 text-gold"
      aria-hidden
      data-nav-tone="light"
    >
      <div ref={lean} className="will-change-transform">
        <div ref={track} className="flex w-max will-change-transform">
          {[0, 1].map((k) => (
            <div key={k} className="flex shrink-0">
              {items.concat(items).map((m, i) => (
                <span key={i} className="display whitespace-nowrap px-6 text-4xl md:text-6xl">
                  {m} <span className="pl-10 text-cream/40">✦</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
