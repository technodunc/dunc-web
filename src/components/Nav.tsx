"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import FloatingNavbar, {
  type FloatingNavbarApi,
} from "./annnimate/floating-navbar";
import { useCart } from "./Cart";
import { DuncLogo } from "./DuncLogo";

const ico = {
  viewBox: "0 0 24 24",
  width: 20,
  height: 20,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};
const BagIcon = (
  <svg {...ico}>
    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
    <path d="M3 6h18" />
    <path d="M16 10a4 4 0 0 1-8 0" />
  </svg>
);
const FlaskIcon = (
  <svg {...ico}>
    <path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2" />
    <path d="M8.5 2h7" />
    <path d="M7 16h10" />
  </svg>
);
const CartIcon = (
  <svg {...ico}>
    <circle cx="9" cy="21" r="1" />
    <circle cx="20" cy="21" r="1" />
    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
  </svg>
);

// An icon that turns into its label on hover or keyboard focus. The label
// is always in the page (it sets the width and is what screen readers
// read); the icon sits on top of it and the two cross over. Styles: .dunc-swap.
const swap = (text: string, icon: React.ReactNode) => (
  <span className="dunc-swap">
    <span className="dunc-swap-text">{text}</span>
    <span className="dunc-swap-icon" aria-hidden>
      {icon}
    </span>
  </span>
);

const LINKS = [
  { label: swap("Shop", BagIcon), href: "/shop" },
  { label: swap("How it's made", FlaskIcon), href: "/#made" },
];

// Site navbar: the Annnimate Floating Navbar (src/components/annnimate).
// Wide open over the hero, folds together after 80px of scroll. There is no
// pill behind it. Instead the text takes its colour from the section under
// it: cream over sections marked data-nav-tone="light" (photo hero, dark
// bands, footer), dark everywhere else.
// The component renders plain <a> tags, so clicks are caught here: links go
// through the Next router and the CTA opens the cart drawer.
export function Nav() {
  const { count, setOpen } = useCart();
  const router = useRouter();
  const pathname = usePathname();
  const [light, setLight] = useState(false);

  useEffect(() => {
    let raf = 0;
    const probe = () => {
      raf = 0;
      const under = document
        .elementsFromPoint(window.innerWidth / 2, 30)
        // Skip the navbar itself and anything that is not page content
        // (overlay roots, dev tools).
        .find(
          (el) =>
            !el.closest(".fnb_wrap") &&
            el.closest("main, footer, [data-nav-tone]"),
        );
      const tone = under?.closest<HTMLElement>("[data-nav-tone]")?.dataset.navTone;
      setLight(tone === "light");
    };
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(probe);
    };
    queue();
    // Again once a page change has painted, and once the first-visit loader
    // (which covers the page) has lifted.
    const settles = [400, 1500, 3200].map((ms) => setTimeout(queue, ms));
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      settles.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [pathname]);

  const api = useRef<FloatingNavbarApi | null>(null);

  // The strip is measured around the cart label; re-measure when it changes.
  useEffect(() => {
    api.current?.refresh();
  }, [count]);

  // Safety net: once scrolling has settled, the glass strip must be either
  // fully there (scrolled) or fully gone (top of page). If the fold animation
  // was left part-way for any reason, snap the navbar to the right state.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const bg = document.querySelector<HTMLElement>(".fnb_wrap.dunc-nav .fnb_bg");
      if (!bg) return;
      const fill = parseFloat(bg.style.getPropertyValue("--fnb-fill") || "0");
      const settled = fill < 0.005 || fill > 0.55;
      const wrongSide = window.scrollY < 40 ? fill > 0.005 : window.scrollY > 120 && fill < 0.55;
      if (!settled || wrongSide) api.current?.refresh();
    };
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(check, 700);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [pathname]);

  const onClick = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const a = (e.target as HTMLElement).closest("a");
    if (!a) return;
    e.preventDefault();
    if (a.classList.contains("fnb_cta")) setOpen(true);
    else router.push(a.getAttribute("href") || "/");
  };

  return (
    // The tone goes on this wrapper, not on the navbar's className: the
    // component adds its own state classes there and React would wipe them.
    <div onClick={onClick} data-nav-light={light || undefined}>
      <FloatingNavbar
        ref={api}
        className="dunc-nav"
        wordmark="dunc"
        mark="dunc"
        logo={<DuncLogo title={null} className="block h-[26px] w-auto" />}
        links={LINKS}
        ctaLabel={swap(
          `Cart (${count})`,
          <>
            {CartIcon}
            <span className="tabular-nums">{count}</span>
          </>,
        )}
        ctaHref="#cart"
      />
    </div>
  );
}
