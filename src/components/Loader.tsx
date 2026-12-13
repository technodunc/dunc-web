"use client";

import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import { useProducts } from "./CatalogProvider";
import type { Product } from "@/lib/products";

// A slim 250 ml can in a 140 x 336 box.
const BODY =
  "M31 18C31 30 22 36 22 50V288C22 302 30 308 34 320Q70 328 106 320C110 308 118 302 118 288V50C118 36 109 30 109 18Z";
// A 60-wide wave, repeated so it can slide and loop.
const WAVE = "M-60 6q15-9 30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0V380H-60z";
const EMPTY = 322; // level offset when the can is empty
const FULL = 4; // and when the colour has reached the lid
const MIN_MS = 1700; // the fill never runs faster than this
const MAX_MS = 6000; // and never waits longer than this for the network

const BUBBLES = [
  { x: 40, r: 2.2, d: 0, t: 2.6 },
  { x: 58, r: 1.4, d: 0.7, t: 2.1 },
  { x: 77, r: 2.6, d: 0.3, t: 3 },
  { x: 92, r: 1.6, d: 1.2, t: 2.4 },
  { x: 104, r: 1.2, d: 0.5, t: 2 },
];

/** What the first screen needs before it can play without pop-in. */
function assets(products: Product[]) {
  const urls = ["/dunc-logo.svg"];
  for (const p of products) {
    if (p.image) urls.push(p.image);
    if (p.heroImage) urls.push(p.heroImage);
  }
  const image = (src: string) =>
    new Promise<void>((done) => {
      const img = new Image();
      img.onload = img.onerror = () => done();
      img.src = src;
    });
  return [document.fonts.ready.then(() => {}), ...urls.map(image)];
}

/**
 * First-visit loader. The can's colour rises with real loading: the fonts,
 * the can labels and the hero backdrops. At 100 the view goes into the can,
 * the colour covers the screen and clears to the hero, whose first slide is
 * the same colour. Sets html[data-ready] so the hero intro starts then.
 * Once per session; skipped for reduced motion.
 */
export function Loader() {
  const [gone, setGone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const can = useRef<HTMLDivElement>(null);
  const level = useRef<SVGGElement>(null);
  const glow = useRef<HTMLDivElement>(null);
  const num = useRef<HTMLSpanElement>(null);
  const products = useProducts();
  // Read once when the loader starts; the list does not change mid-load.
  const toLoad = useRef(products);
  const { bg, deep } = products[0]?.colors ?? { bg: "#d9a441", deep: "#14110e" };

  useEffect(() => {
    const html = document.documentElement;
    const el = root.current;
    if (!el) return;
    const done = () => {
      html.dataset.ready = "1";
      el.style.display = "none";
      requestAnimationFrame(() => setGone(true));
    };
    let seen = false;
    try {
      seen = sessionStorage.getItem("dunc-loaded") === "1";
    } catch {}
    if (seen || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      done();
      return;
    }

    // Real progress: the share of assets that have arrived.
    const list = assets(toLoad.current);
    let arrived = 0;
    list.forEach((p) => p.then(() => arrived++));
    const start = performance.now();
    let shown = 0;
    let tl: gsap.core.Timeline | null = null;

    const paint = () => {
      if (num.current) num.current.textContent = `${Math.round(shown)}%`;
      level.current?.setAttribute(
        "transform",
        `translate(0 ${EMPTY + (FULL - EMPTY) * (shown / 100)})`,
      );
      if (glow.current) glow.current.style.opacity = String(0.55 * (shown / 100));
    };

    const exit = () => {
      try {
        sessionStorage.setItem("dunc-loaded", "1");
      } catch {}
      if (can.current) can.current.style.filter = "none"; // a shadow that size is costly
      tl = gsap
        .timeline({ onComplete: done })
        .to(el.querySelectorAll("[data-fade]"), { opacity: 0, duration: 0.35, ease: "power2.out" }, 0.15)
        // Into the can: the print and the metal fall away, the colour stays.
        .to(el.querySelectorAll("[data-detail]"), { opacity: 0, duration: 0.55, ease: "power1.in" }, "<")
        .to(can.current, { scale: 30, duration: 1.05, ease: "power3.in", force3D: false }, "<")
        .add(() => {
          el.style.background = bg;
          html.dataset.ready = "1";
        })
        .to(el, { opacity: 0, duration: 0.6, ease: "power2.out" });
    };

    const tick = () => {
      const elapsed = performance.now() - start;
      const real = elapsed > MAX_MS ? 1 : arrived / list.length;
      const target = Math.min(real, elapsed / MIN_MS) * 100;
      shown += (target - shown) * 0.09;
      if (target >= 100 && shown > 99.4) {
        shown = 100;
        paint();
        gsap.ticker.remove(tick);
        exit();
        return;
      }
      paint();
    };
    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      tl?.kill();
    };
  }, [bg]);

  if (gone) return null;
  return (
    <div ref={root} aria-hidden data-nav-tone="light" className="dunc-loader">
      <div className="dunc-loader_logo" data-fade />
      <div ref={glow} className="dunc-loader_glow" data-fade style={{ background: bg }} />
      <div ref={can} className="dunc-loader_can">
        <svg viewBox="0 0 140 336" fill="none">
          <defs>
            <clipPath id="dl-body">
              <path d={BODY} />
            </clipPath>
            {/* brushed aluminium */}
            <linearGradient id="dl-metal" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#4d5155" />
              <stop offset="0.14" stopColor="#a9adb2" />
              <stop offset="0.3" stopColor="#f3f4f5" />
              <stop offset="0.46" stopColor="#b9bdc1" />
              <stop offset="0.72" stopColor="#7c8085" />
              <stop offset="0.88" stopColor="#c4c7cb" />
              <stop offset="1" stopColor="#45484c" />
            </linearGradient>
            {/* roundness: dark edges, one long highlight */}
            <linearGradient id="dl-round" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#000" stopOpacity="0.5" />
              <stop offset="0.16" stopColor="#000" stopOpacity="0.08" />
              <stop offset="0.27" stopColor="#fff" stopOpacity="0.42" />
              <stop offset="0.36" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.7" stopColor="#000" stopOpacity="0.04" />
              <stop offset="0.9" stopColor="#000" stopOpacity="0.34" />
              <stop offset="1" stopColor="#000" stopOpacity="0.6" />
            </linearGradient>
            <linearGradient id="dl-lid" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#eceeef" />
              <stop offset="1" stopColor="#8a8e93" />
            </linearGradient>
            {/* the colour shows only below the liquid level */}
            <mask id="dl-level" maskUnits="userSpaceOnUse" x="0" y="0" width="140" height="336">
              <g ref={level} transform={`translate(0 ${EMPTY})`}>
                <path className="dunc-loader_wave" d={WAVE} fill="#fff" />
              </g>
            </mask>
            <mask id="dl-logo" maskUnits="userSpaceOnUse" x="0" y="0" width="140" height="336" style={{ maskType: "alpha" }}>
              <image href="/dunc-logo.svg" x="-4" y="117" width="148" height="86" transform="rotate(-90 70 160)" preserveAspectRatio="xMidYMid meet" />
            </mask>
          </defs>

          <g clipPath="url(#dl-body)">
            {/* bare can */}
            <rect width="140" height="336" fill="url(#dl-metal)" />
            {/* the print rises with the liquid */}
            <g mask="url(#dl-level)">
              <rect width="140" height="336" fill={bg} />
              <g data-detail>
                <rect width="140" height="336" fill={deep} mask="url(#dl-logo)" />
                <rect x="22" y="262" width="96" height="14" fill={deep} />
                <rect x="22" y="279" width="96" height="2" fill={deep} opacity="0.6" />
                {BUBBLES.map((b) => (
                  <circle
                    key={b.x}
                    className="dunc-loader_bubble"
                    cx={b.x}
                    cy="300"
                    r={b.r}
                    fill="#fff"
                    style={{ animationDelay: `${b.d}s`, animationDuration: `${b.t}s` }}
                  />
                ))}
              </g>
            </g>
            <g data-detail>
              {/* unpainted shoulder and base */}
              <path d="M22 18h96v30H22z" fill="url(#dl-metal)" opacity="0.92" />
              <path d="M22 296h96v40H22z" fill="url(#dl-metal)" opacity="0.92" />
              <path d="M22 48.5h96M22 296h96" stroke="#000" strokeOpacity="0.28" />
              <path d="M26 40h88M30 306h80M33 314h74" stroke="#fff" strokeOpacity="0.3" strokeWidth="0.8" />
              <rect width="140" height="336" fill="url(#dl-round)" />
            </g>
          </g>

          {/* lid, rim and pull tab */}
          <g data-detail>
            <ellipse cx="70" cy="18" rx="39.5" ry="6.5" fill="url(#dl-lid)" stroke="#5c6064" strokeWidth="1" />
            <ellipse cx="70" cy="18" rx="33" ry="4.6" fill="#9fa3a8" stroke="#6d7176" strokeWidth="0.8" />
            <ellipse cx="62" cy="18.4" rx="9" ry="2.2" fill="#3c3f43" />
            <path d="M66 15.2h17a3 3 0 0 1 0 6H66a3 3 0 0 1 0-6z" fill="#dfe1e3" stroke="#6d7176" strokeWidth="0.7" />
            <ellipse cx="80" cy="18.2" rx="2.6" ry="1.4" fill="#6d7176" />
          </g>
        </svg>
      </div>
      <div className="dunc-loader_foot" data-fade>
        <span className="font-serif text-xl italic md:text-2xl">Brewing slow</span>
        <span ref={num} className="display dunc-loader_num">
          0%
        </span>
      </div>
    </div>
  );
}
