// Types for the Annnimate Floating Navbar (the component ships as JSX).
import type { ForwardRefExoticComponent, RefAttributes } from "react";

export type FloatingNavbarProps = {
  className?: string;
  threshold?: number;
  duration?: number;
  ease?: string;
  mode?: "toggle" | "scrub" | string;
  offset?: number;
  mark?: string;
  wordmark?: string;
  links?: { label: React.ReactNode; href: string }[];
  ctaLabel?: React.ReactNode;
  ctaHref?: string;
  hideStartRef?: React.RefObject<HTMLElement | null> | null;
  hideStart?: string | null;
};

export type FloatingNavbarApi = {
  dock: () => void;
  undock: () => void;
  /** Re-measure and jump to the state that matches the current scroll. */
  refresh: () => void;
  demo: () => unknown;
};

declare const FloatingNavbar: ForwardRefExoticComponent<
  FloatingNavbarProps & RefAttributes<FloatingNavbarApi>
>;
export default FloatingNavbar;
