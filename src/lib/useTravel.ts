"use client";

import { useSyncExternalStore } from "react";

// The travelling can runs on wider screens with motion allowed. Phones and
// reduced-motion visitors get one can per section instead.
const QUERY = "(min-width: 768px) and (prefers-reduced-motion: no-preference)";

const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** true = one can travels between sections; false = a can per section; null = not known yet (server). */
export function useTravel(): boolean | null {
  return useSyncExternalStore<boolean | null>(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => null,
  );
}
