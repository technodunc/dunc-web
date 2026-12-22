"use client";

import { ArrowLeft, ArrowRight, CircleHelp, X } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { type Tour as TourDef, tourFor } from "@/lib/admin/tours";

// Kept on the device: which guides the person has closed, and "all guides off".
const SEEN = "dunc_tour_seen_";
const OFF = "dunc_tour_off";
const CHANGED = "dunc-tour-change";

const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGED, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener("storage", notify);
  };
};
const read = (key: string) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return "1"; // Storage is blocked: do not show guides again and again.
  }
};
const write = (key: string, value: string | null) => {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* Storage is blocked. The guide closes for this visit only. */
  }
  window.dispatchEvent(new Event(CHANGED));
};

function usePortalPath(base: string) {
  const pathname = usePathname();
  return (
    (base && pathname.startsWith(base)
      ? pathname.slice(base.length)
      : pathname.replace(/^\/admin(?=\/|$)/, "")) || "/"
  );
}

/** The part of the screen a step points at; null when it is not on the screen. */
function find(target?: string): HTMLElement | null {
  if (!target) return null;
  const shown = (el: Element | null | undefined): el is HTMLElement =>
    !!el && el.getClientRects().length > 0;
  if (target.startsWith("css:")) {
    return [...document.querySelectorAll(target.slice(4))].find(shown) ?? null;
  }
  const text = target.slice(5).toLowerCase();
  const el = [
    ...document.querySelectorAll(
      "main h1, main h2, main h3, main summary, main button, main a",
    ),
  ].find(
    (e) =>
      shown(e) &&
      (e.textContent ?? "")
        .replace(/^\s*\d*\s*(step \d+:)?\s*/i, "")
        .trim()
        .toLowerCase()
        .startsWith(text),
  );
  if (!shown(el)) return null;
  // A heading stands for its whole block.
  return /^H[1-3]$/.test(el.tagName)
    ? (el.closest<HTMLElement>("section, .card") ?? el)
    : el;
}

/** The ? button at the bottom right: opens the guide of the screen again. */
export function TourButton({ base }: { base: string }) {
  const tour = tourFor(usePortalPath(base));
  if (!tour) return null;
  return (
    <button
      type="button"
      className="tour-help"
      aria-label="Show the guide for this screen"
      title="Show the guide for this screen"
      onClick={() => {
        write(OFF, null);
        write(SEEN + tour.key, null);
      }}
    >
      <CircleHelp size={18} aria-hidden />
    </button>
  );
}

/** Shows the guide of the screen the first time the person opens it. */
export function TourHost({ base }: { base: string }) {
  const tour = tourFor(usePortalPath(base));
  const hidden = useSyncExternalStore(
    subscribe,
    () => !tour || !!read(OFF) || !!read(SEEN + tour.key),
    () => true,
  );
  if (!tour || hidden) return null;
  return <Runner key={tour.key} tour={tour} />;
}

/** Waits until the screen itself is on the page (not its loading skeleton). */
function Runner({ tour }: { tour: TourDef }) {
  const loaded = () => !!document.querySelector("main h1");
  const [ready, setReady] = useState(loaded);
  useEffect(() => {
    if (ready) return;
    const seen = new MutationObserver(() => {
      if (loaded()) setReady(true);
    });
    seen.observe(document.body, { childList: true, subtree: true });
    return () => seen.disconnect();
  }, [ready]);
  return ready ? <Steps tour={tour} /> : null;
}

function Steps({ tour }: { tour: TourDef }) {
  // A step marked "only if shown" is left out when its part is not on the screen.
  const [steps] = useState(() =>
    tour.steps.filter((x) => !x.onlyIfShown || find(x.target)),
  );
  const [at, setAt] = useState(0);
  const step = steps[at];
  const last = at === steps.length - 1;
  const dim = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => write(SEEN + tour.key, "1"), [tour.key]);

  // Put the highlight on the target and the note next to it.
  const place = useCallback(() => {
    const s = spot.current;
    const c = card.current;
    const d = dim.current;
    if (!s || !c || !d) return;
    const el = find(step.target);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 12;
    if (!el) {
      s.style.cssText = "display:none";
      d.style.clipPath = "none";
      c.style.top = `${Math.max(gap, (vh - c.offsetHeight) / 2)}px`;
      c.style.left = `${Math.max(gap, (vw - c.offsetWidth) / 2)}px`;
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = 6;
    const top = Math.max(4, r.top - pad);
    const bottom = Math.min(vh - 4, r.bottom + pad);
    const left = Math.max(4, r.left - pad);
    const right = Math.min(vw - 4, r.right + pad);
    s.style.cssText = `top:${top}px;left:${left}px;width:${right - left}px;height:${Math.max(0, bottom - top)}px`;
    // Dim all of the screen but the target.
    d.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${left}px ${top}px, ${right}px ${top}px, ${right}px ${bottom}px, ${left}px ${bottom}px, ${left}px ${top}px)`;
    const h = c.offsetHeight;
    const w = c.offsetWidth;
    let y = bottom + gap;
    if (y + h > vh - gap) y = top - gap - h; // no room below: go above
    if (y < gap) y = Math.max(gap, vh - h - gap); // no room above: sit on the bottom edge
    c.style.top = `${y}px`;
    c.style.left = `${Math.min(Math.max(gap, left), vw - w - gap)}px`;
  }, [step.target]);

  useLayoutEffect(() => {
    find(step.target)?.scrollIntoView({ block: "center", behavior: "instant" });
    place();
    next.current?.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    // The screen can change below the guide (a list loads, a row opens).
    let frame = 0;
    const seen = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    });
    const main = document.querySelector("main");
    if (main) seen.observe(main, { childList: true, subtree: true });
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [place, step.target]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight" && !last) setAt((n) => n + 1);
      else if (e.key === "ArrowLeft") setAt((n) => Math.max(0, n - 1));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close, last]);

  return (
    <div className="tour">
      <div ref={dim} className="tour-dim" aria-hidden />
      <div ref={spot} className="tour-spot" aria-hidden />
      <div
        ref={card}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
      >
        <div className="flex items-start gap-3">
          <p className="flex-1 pt-0.5 text-xs text-muted" aria-live="polite">
            Guide · {at + 1} of {steps.length}
          </p>
          <button
            type="button"
            className="btn btn-ghost btn-sm -mr-1.5 -mt-1.5 px-2!"
            onClick={close}
            aria-label="Close the guide"
            title="Close the guide"
          >
            <X size={14} aria-hidden />
          </button>
        </div>
        <h2 id="tour-title" className="mt-1 text-sm font-semibold">
          {step.title}
        </h2>
        <p
          id="tour-body"
          className="mt-1 text-[13px] leading-relaxed text-muted"
        >
          {step.body}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={close}
          >
            Skip
          </button>
          <span className="flex-1" />
          {at > 0 && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setAt(at - 1)}
            >
              <ArrowLeft size={14} aria-hidden />
              Previous
            </button>
          )}
          <button
            ref={next}
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => (last ? close() : setAt(at + 1))}
          >
            {last ? "Done" : "Next"}
            {!last && <ArrowRight size={14} aria-hidden />}
          </button>
        </div>
        {at === 0 && (
          <button
            type="button"
            className="mt-3 text-xs text-muted underline underline-offset-2 hover:text-fg"
            onClick={() => write(OFF, "1")}
          >
            Do not show guides on other screens
          </button>
        )}
      </div>
    </div>
  );
}
