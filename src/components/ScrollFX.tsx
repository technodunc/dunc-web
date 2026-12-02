"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

/**
 * One place for all scroll motion. Markup opts in with data attributes:
 *   data-parallax="-20"   move by N percent of own height across the viewport
 *   data-reveal           fade and rise when it enters (data-reveal="lines" for .line masks)
 *   data-hscroll          pinned horizontal scroll; needs a child [data-htrack]
 *   data-scale            image slowly scales down as it crosses the viewport
 */
export function ScrollFX() {
  const pathname = usePathname();

  // Smooth scrolling, once.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ lerp: 0.1, anchors: true });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  // Per-page triggers.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const mm = gsap.matchMedia();

    mm.add("all", () => {
      gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((el) => {
        const amount = Number(el.dataset.parallax) || -15;
        gsap.fromTo(
          el,
          { yPercent: -amount / 2 },
          {
            yPercent: amount / 2,
            ease: "none",
            scrollTrigger: {
              trigger: el.closest("[data-parallax-root]") || el,
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          },
        );
      });

      gsap.utils.toArray<HTMLElement>("[data-scale]").forEach((el) => {
        gsap.fromTo(
          el,
          { scale: 1.12 },
          {
            scale: 1,
            ease: "none",
            scrollTrigger: {
              trigger: el.parentElement,
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          },
        );
      });

      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
        const lines = el.dataset.reveal === "lines";
        const st = { trigger: el, start: "top 85%", once: true };
        if (lines) {
          gsap.set(el, { opacity: 1 });
          gsap.from(el.querySelectorAll(".line > span"), {
            yPercent: 110,
            duration: 1.1,
            ease: "expo.out",
            stagger: 0.09,
            scrollTrigger: st,
          });
        } else {
          gsap.fromTo(
            el,
            { opacity: 0, y: 50 },
            {
              opacity: 1,
              y: 0,
              duration: 1,
              ease: "expo.out",
              delay: Number(el.dataset.delay) || 0,
              scrollTrigger: st,
            },
          );
        }
      });
    });

    // Pinned horizontal scroll on desktop. Phones get a native swipe row.
    mm.add("(min-width: 768px)", () => {
      gsap.utils.toArray<HTMLElement>("[data-hscroll]").forEach((el) => {
        const track = el.querySelector<HTMLElement>("[data-htrack]");
        if (!track) return;
        const dist = () => track.scrollWidth - window.innerWidth;
        const tween = gsap.to(track, {
          x: () => -dist(),
          ease: "none",
          scrollTrigger: {
            trigger: el,
            pin: true,
            // Pins add height to the page. Measure this one before any
            // trigger further down (the brewing rail), or those start early.
            refreshPriority: 1,
            scrub: 0.6,
            end: () => `+=${dist()}`,
            invalidateOnRefresh: true,
          },
        });
        // Images inside panels drift against the scroll direction.
        track.querySelectorAll<HTMLElement>("[data-hdrift]").forEach((img) => {
          gsap.fromTo(
            img,
            { xPercent: 12, rotate: 6 },
            {
              xPercent: -12,
              rotate: -6,
              ease: "none",
              scrollTrigger: {
                trigger: img.closest("[data-panel]"),
                containerAnimation: tween,
                start: "left right",
                end: "right left",
                scrub: true,
              },
            },
          );
        });
      });
    });

    const refresh = () => {
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    };
    window.addEventListener("load", refresh);
    const t = setTimeout(refresh, 600);
    return () => {
      clearTimeout(t);
      window.removeEventListener("load", refresh);
      mm.revert();
    };
  }, [pathname]);

  return null;
}
