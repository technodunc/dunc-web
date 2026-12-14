"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Toaster } from "sonner";
import { THEME_COOKIE } from "@/lib/admin/theme";

export type Theme = "light" | "dark";

const DARK = "(prefers-color-scheme: dark)";

function subscribe(notify: () => void) {
  const media = window.matchMedia(DARK);
  const seen = new MutationObserver(notify);
  seen.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  media.addEventListener("change", notify);
  return () => {
    seen.disconnect();
    media.removeEventListener("change", notify);
  };
}

/** The chosen mode; with no choice yet, the mode of the device. */
function current(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return window.matchMedia(DARK).matches ? "dark" : "light";
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current, () => "light" as Theme);
}

function choose(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  // Not a secret: it only holds "light" or "dark". Kept for one year.
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
}

/** Light and dark switch. Every copy on the page shows the same state. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title={dark ? "Change to light mode" : "Change to dark mode"}
      className={`theme-switch ${className}`}
      onClick={() => choose(dark ? "light" : "dark")}
    >
      <span className="theme-switch-thumb">
        {dark ? <Moon size={12} aria-hidden /> : <Sun size={12} aria-hidden />}
      </span>
    </button>
  );
}

/** The switch with its label, for the Settings screen. */
export function ThemeSetting() {
  const theme = useTheme();
  return (
    <section
      className="card mb-6 flex items-center gap-4 p-4 sm:p-5"
      aria-labelledby="appearance-title"
    >
      <div className="min-w-0 flex-1">
        <h2 id="appearance-title" className="text-sm font-medium">
          Appearance
        </h2>
        <p className="mt-0.5 text-[13px] text-muted">
          {theme === "dark" ? "Dark mode is on." : "Light mode is on."} The
          choice is kept on this device.
        </p>
      </div>
      <ThemeToggle />
    </section>
  );
}

/** Toasts in the same mode as the portal. */
export function ThemeToaster() {
  const theme = useTheme();
  return <Toaster position="top-right" theme={theme} richColors closeButton />;
}
