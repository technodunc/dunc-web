"use client";

import { useEffect, useRef, useState } from "react";
import { Can3D, type CanMix } from "./Can3D";
import { useProducts } from "./CatalogProvider";
import { useTravel } from "@/lib/useTravel";

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

/**
 * One 3D can for the top of the home page. It sits in the hero, glides down
 * and across into the flavour section as you scroll, then holds its place
 * while the flavour panels slide past behind it, swapping its label for each.
 *
 * It is a fixed layer that reads "slots" in the page every frame:
 *   [data-can-slot="hero"]   where the can rests in the hero
 *   [data-can-slot="panel"]  where it rests in each flavour panel
 * Each slot carries data-slug for the label to show there. HeroSlider and
 * PanelCan render the slots (and their own can when this one is off).
 */
export function TravelCan() {
  const products = useProducts();
  const first = products[0]?.slug ?? "";
  const travel = useTravel();
  const box = useRef<HTMLDivElement>(null);
  const want = useRef(first);
  // What the can's label shows: a blend of two flavours, set every frame.
  const mix = useRef<CanMix | null>({
    a: first,
    b: first,
    t: 0,
    kick: 0,
  });
  const [slug, setSlug] = useState(first);

  useEffect(() => {
    if (!travel) return;
    const el = box.current;
    if (!el) return;
    let raf = 0;
    let heroShown = "";
    let heroFade: { from: string; to: string; t0: number } | null = null;
    let kick = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const hero = document.querySelector<HTMLElement>('[data-can-slot="hero"]');
      const panels = Array.from(
        document.querySelectorAll<HTMLElement>('[data-can-slot="panel"]'),
      );
      const section = document.querySelector<HTMLElement>("[data-hscroll]");
      const first = panels[0];
      const firstPanel = first?.closest<HTMLElement>("[data-panel]");
      if (!hero || !first || !firstPanel || !section) {
        el.style.visibility = "hidden";
        return;
      }

      const hr = hero.getBoundingClientRect();
      const sr = first.getBoundingClientRect();
      const pr = firstPanel.getBoundingClientRect();

      // The box keeps the hero slot's size and is scaled from there, so the
      // 3D canvas never has to resize mid-flight.
      if (Math.abs(el.offsetHeight - hr.height) > 1) {
        el.style.width = `${hr.width}px`;
        el.style.height = `${hr.height}px`;
      }

      // 0 at the top of the page, 1 when the flavour section reaches the top.
      const pinned = section.parentElement?.classList.contains("pin-spacer")
        ? section.parentElement
        : section;
      const sectionTop = pinned.getBoundingClientRect().top + window.scrollY;
      const t = smooth((window.scrollY / Math.max(1, sectionTop) - 0.06) / 0.94);

      // Resting spot inside a flavour panel, measured from the panel's left edge.
      const home = sr.left + sr.width / 2 - pr.left;
      // Until the first panel has fully arrived, ride along with it, but wait
      // in the gap between the section's headline and the panel's own text.
      // After that, hold still while the panels slide past.
      const px = pr.left > 0 ? Math.min(pr.left + home, window.innerWidth * 0.71) : home;
      const py = sr.top + sr.height / 2;

      const cx = lerp(hr.left + hr.width / 2, px, t);
      const cy = lerp(hr.top + hr.height / 2, py, t);
      const h = lerp(hr.height, sr.height, t);
      const scale = h / Math.max(1, el.offsetHeight);
      const tilt = Math.sin(t * Math.PI) * -9;

      el.style.transform = `translate3d(${cx - el.offsetWidth / 2}px, ${cy - el.offsetHeight / 2}px, 0) scale(${scale}) rotate(${tilt}deg)`;
      const off = cy + h / 2 < -40 || cy - h / 2 > window.innerHeight + 40;
      el.style.visibility = off ? "hidden" : "visible";

      // ---- Label ----
      // In the hero: the slide's flavour, dissolving when the slide changes.
      const heroSlug = hero.dataset.slug || want.current;
      if (!heroShown) heroShown = heroSlug;
      if (heroSlug !== heroShown) {
        heroFade = { from: heroShown, to: heroSlug, t0: now };
        heroShown = heroSlug;
        kick += 1;
      }
      let a = heroSlug;
      let b = heroSlug;
      let k = 0;
      if (heroFade) {
        const u = (now - heroFade.t0) / 700;
        if (u >= 1) heroFade = null;
        else {
          a = heroFade.from;
          b = heroFade.to;
          k = smooth(u);
        }
      }
      // In the flavour section: tied to the scroll, so the label dissolves
      // from one flavour to the next while the panels trade places.
      const f = clamp(-pr.left / Math.max(1, pr.width), 0, panels.length - 1);
      const i = Math.floor(f);
      const pa = panels[i].dataset.slug || heroSlug;
      const pb = panels[Math.min(i + 1, panels.length - 1)].dataset.slug || pa;
      const pk = smooth((f - i - 0.2) / 0.6);
      // And on the way down from the hero: hero flavour into the first panel's.
      const s = smooth((t - 0.3) / 0.4);
      if (s >= 1) {
        a = pa;
        b = pb;
        k = pk;
      } else if (s > 0 && !heroFade) {
        a = heroSlug;
        b = pa;
        k = s;
      }
      mix.current = { a, b, t: k, kick };

      // For screen readers: the flavour that is mostly showing.
      const next = k < 0.5 ? a : b;
      if (next !== want.current) {
        want.current = next;
        setSlug(next);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [travel]);

  const p = products.find((x) => x.slug === slug) ?? products[0];
  if (!travel || !p) return null;

  return (
    <div
      ref={box}
      className="fixed left-0 top-0 z-20 will-change-transform"
      style={{ visibility: "hidden" }}
    >
      <Can3D p={p} spin={0.4} start={-0.3} fallback={false} scrollSpin mix={mix} />
    </div>
  );
}
