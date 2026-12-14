"use client";

import { useMemo, useState } from "react";
import { ProductCard } from "./ProductCard";
import { useProducts } from "./CatalogProvider";

const SORTS = [
  { id: "featured", label: "Featured" },
  { id: "az", label: "Name A–Z" },
  { id: "za", label: "Name Z–A" },
] as const;
type Sort = (typeof SORTS)[number]["id"];


/**
 * Search, taste filters and sort for the shop grid.
 * Desktop: one row. Phones: search on top, then a swipeable row of chips.
 */
export function ShopBrowser() {
  const products = useProducts();
  // Every taste a flavour is tagged with, in the order they first appear.
  const TASTES = useMemo(
    () => Array.from(new Set(products.flatMap((p) => p.profile))),
    [products],
  );
  const [q, setQ] = useState("");
  const [tastes, setTastes] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>("featured");

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const hit = products.filter((p) => {
      // Search looks at everything written about a flavour, serving notes
      // included, so "lime" or "ice" finds the right can.
      const text = [p.name, p.tagline, p.description, p.serve, ...p.tags, ...p.profile]
        .join(" ")
        .toLowerCase();
      return (
        (!needle || text.includes(needle)) &&
        tastes.every((t) => p.profile.includes(t))
      );
    });
    if (sort === "az") hit.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "za") hit.sort((a, b) => b.name.localeCompare(a.name));
    return hit;
  }, [products, q, tastes, sort]);

  const toggle = (t: string) =>
    setTastes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  const active = q.trim() !== "" || tastes.length > 0;
  const reset = () => {
    setQ("");
    setTastes([]);
  };

  const chip = (on: boolean) =>
    `shrink-0 snap-start rounded-full border px-4 py-2 text-sm font-semibold transition-colors duration-200 ${
      on
        ? "border-ink bg-ink text-cream"
        : "border-ink/20 bg-transparent hover:border-ink"
    }`;

  return (
    <div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        {/* Search */}
        <label className="relative block md:w-72 md:shrink-0">
          <span className="sr-only">Search flavours</span>
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 opacity-50"
            aria-hidden
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search flavours"
            className="h-12 w-full rounded-full border border-ink/20 bg-paper pl-11 pr-4 text-base outline-none transition-colors placeholder:text-stone focus:border-ink"
          />
        </label>

        {/* Taste chips: swipeable on phones, wrapping on desktop */}
        <div
          role="group"
          aria-label="Filter by taste"
          className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-1 md:flex-wrap md:overflow-visible md:px-0 md:pb-0 [&::-webkit-scrollbar]:hidden"
        >
          <button
            onClick={() => setTastes([])}
            aria-pressed={tastes.length === 0}
            className={chip(tastes.length === 0)}
          >
            All
          </button>
          {TASTES.map((t) => (
            <button
              key={t}
              onClick={() => toggle(t)}
              aria-pressed={tastes.includes(t)}
              className={chip(tastes.includes(t))}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Sort */}
        <label className="flex items-center gap-2 text-sm font-semibold md:shrink-0">
          <span className="text-stone">Sort</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="h-12 cursor-pointer rounded-full border border-ink/20 bg-paper px-4 pr-8 font-semibold outline-none focus:border-ink"
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="mt-5 text-sm text-stone" aria-live="polite">
        {list.length} of {products.length} flavours
        {active && (
          <button onClick={reset} className="ml-3 font-semibold text-ink underline underline-offset-4">
            Clear filters
          </button>
        )}
      </p>

      {list.length > 0 ? (
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {list.map((p, i) => (
            <ProductCard key={p.slug} p={p} i={i} />
          ))}
        </div>
      ) : (
        <div className="mt-5 rounded-[2rem] border border-dashed border-ink/25 px-6 py-16 text-center">
          <p className="display text-4xl">Nothing matches that.</p>
          <p className="mt-2 text-stone">Try a different word, or clear the filters.</p>
          <button
            onClick={reset}
            className="mt-6 rounded-full bg-ink px-6 py-3 font-bold text-cream"
          >
            Show all flavours
          </button>
        </div>
      )}
    </div>
  );
}
