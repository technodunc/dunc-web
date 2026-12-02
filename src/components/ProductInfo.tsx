"use client";

import { useId, useState } from "react";
import {
  NUTRITION,
  NUTRITION_IS_SAMPLE,
  ingredientGroups,
  type IngredientGroup,
  type Product,
} from "@/lib/products";

// One simple line icon per ingredient group.
const ICONS: Record<IngredientGroup["kind"], React.ReactNode> = {
  culture: (
    <>
      <circle cx="8" cy="9" r="3" />
      <circle cx="16.5" cy="7.5" r="2" />
      <circle cx="14.5" cy="16" r="3.5" />
    </>
  ),
  tea: (
    <>
      <path d="M4 9h13v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" />
      <path d="M17 10h1.5a2 2 0 0 1 0 4H17" />
      <path d="M8 3v3M12 3v3" />
    </>
  ),
  herbs: (
    <>
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </>
  ),
  spices: <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />,
  flavour: <path d="M12 2.7c3 3.6 6 6.7 6 10.3a6 6 0 0 1-12 0c0-3.600 3-6.700 6-10.300z" />,
  sweet: (
    <>
      <path d="M12 2 3 7v10l9 5 9-5V7z" />
      <path d="m3 7 9 5 9-5M12 12v10" />
    </>
  ),
  water: (
    <path d="M2 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0" />
  ),
  love: (
    <path d="M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.700-1.700a5 5 0 0 0-7.100 7.100L12 21.500l8.800-8.800a5 5 0 0 0 0-7.100z" />
  ),
};

const TABS = ["Details", "Nutrition facts", "Ingredients", "How to serve"] as const;
type Tab = (typeof TABS)[number];

/**
 * Product facts behind four tabs: Details, Nutrition facts, Ingredients,
 * How to serve. Details is a stack of bold one-line benefits; Nutrition
 * facts is laid out like a pack label (serving, calories, nutrient rows,
 * then a two-column block).
 */
export function ProductInfo({ p }: { p: Product }) {
  const [tab, setTab] = useState<Tab>("Details");
  const id = useId();
  const deep = p.colors.deep;
  const hair = `${deep}33`;

  const details = [
    "Under 4 g sugar a can",
    "Real brewed tea",
    "Live kombucha culture",
    "Nothing artificial",
    p.tags.slice(0, 3).join(", "),
    "Small batch, brewed in India",
  ];

  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.indexOf(tab);
    if (e.key === "ArrowRight") setTab(TABS[(i + 1) % TABS.length]);
    if (e.key === "ArrowLeft") setTab(TABS[(i - 1 + TABS.length) % TABS.length]);
  };

  return (
    <div className="min-w-0">
      <div
        role="tablist"
        aria-label={`${p.name} facts`}
        onKeyDown={onKey}
        className="-mx-6 flex gap-6 overflow-x-auto px-6 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {TABS.map((t) => {
          const on = t === tab;
          return (
            <button
              key={t}
              role="tab"
              id={`${id}-${t}`}
              aria-selected={on}
              aria-controls={`${id}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => setTab(t)}
              className={`relative shrink-0 whitespace-nowrap pb-2.5 text-sm font-semibold transition-opacity duration-200 ${on ? "opacity-100" : "opacity-55 hover:opacity-100"}`}
            >
              {t}
              <span
                aria-hidden
                className={`absolute inset-x-0 bottom-0 h-0.5 origin-left transition-transform duration-300 ${on ? "scale-x-100" : "scale-x-0"}`}
                style={{ background: deep }}
              />
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-${tab}`}
        key={tab}
        className="dunc-tabpanel pt-7"
      >
        {tab === "Details" && (
          <ul>
            {details.map((d, i) => (
              <li
                key={d}
                className="display py-2.5 text-3xl md:text-4xl"
                style={{ borderTop: i ? `1px solid ${hair}` : undefined }}
              >
                {d}
              </li>
            ))}
          </ul>
        )}

        {tab === "Nutrition facts" && (
          <div className="max-w-md">
            <h3 className="display text-4xl">Nutrition facts</h3>
            <p className="mt-1 text-sm font-bold">Serving size {NUTRITION.serving}</p>
            <div className="mt-2 h-1" style={{ background: deep }} />
            <p className="mt-2 text-xs font-bold">Amount per serving</p>
            <p className="flex items-end justify-between">
              <span className="display text-4xl">Calories</span>
              <span className="display text-5xl tabular-nums">{NUTRITION.calories}</span>
            </p>
            <div className="mt-1 h-[3px]" style={{ background: deep }} />
            <dl>
              {NUTRITION.rows.map((r) => (
                <div
                  key={r.label}
                  className="flex gap-2 py-2 text-sm"
                  style={{ borderBottom: `1px solid ${hair}` }}
                >
                  <dt className={r.sub ? "pl-4" : "font-bold"}>{r.label}</dt>
                  <dd className="tabular-nums">{r.value}</dd>
                </div>
              ))}
            </dl>
            <div className="h-[3px]" style={{ background: deep }} />
            <dl className="grid grid-cols-2 gap-x-6">
              {NUTRITION.extra.map((r) => (
                <div
                  key={r.label}
                  className="flex gap-2 py-2 text-sm"
                  style={{ borderBottom: `1px solid ${hair}` }}
                >
                  <dt>{r.label}</dt>
                  <dd className="tabular-nums">{r.value}</dd>
                </div>
              ))}
            </dl>
            {NUTRITION_IS_SAMPLE && (
              <p className="mt-3 text-xs opacity-65">
                Sample values. Lab-tested figures will replace these.
              </p>
            )}
          </div>
        )}

        {tab === "Ingredients" && (
          <ul className="max-w-lg">
            {ingredientGroups(p).map((g, i) => (
              <li
                key={g.kind}
                className="flex items-start gap-4 py-3.5"
                style={{ borderTop: i ? `1px solid ${hair}` : undefined }}
              >
                <span
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full"
                  style={{ background: `${deep}14` }}
                  aria-hidden
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="22"
                    height="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {ICONS[g.kind]}
                  </svg>
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className="font-bold">{g.title}</p>
                  <p className="mt-0.5 text-sm leading-relaxed opacity-75">
                    {g.items.join(" · ")}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}

        {tab === "How to serve" && (
          <p className="max-w-lg text-base leading-relaxed">{p.serve}</p>
        )}
      </div>
    </div>
  );
}
