"use client";

import { useState } from "react";
import { useCart } from "./Cart";
import {
  PACKS,
  inr,
  packPrice,
  soldOut,
  type Product,
} from "@/lib/products";
import { useCities } from "./CatalogProvider";

// The purchase panel on a flavour page: price, pack size, quantity, add to cart. One card, light borders, one strong button.
export function BuyBox({ p }: { p: Product }) {
  const { add } = useCart();
  const cities = useCities();
  const out = soldOut(p);
  const [pack, setPack] = useState<number>(p.packs[0]?.cans ?? PACKS[0]);
  const [qty, setQty] = useState(1);
  const { deep, soft } = p.colors;

  const unit = packPrice(p, pack);
  const total = qty * unit;
  const perCan = Math.round(unit / pack);
  const line = `${deep}26`; // hairline in the flavour's dark shade
  const tint = `${deep}12`;

  return (
    <div
      className="rounded-[1.75rem] p-5 md:p-6"
      style={{ background: "rgba(255,255,255,0.55)", border: `1px solid ${line}` }}
    >
      {/* Price */}
      <div className="flex items-end justify-between gap-4">
        <p className="flex items-baseline gap-3">
          <span className="display text-6xl tabular-nums">{inr(total)}</span>
        </p>
        <p className="pb-1 text-sm font-semibold opacity-70">
          {inr(perCan)} a can
        </p>
      </div>

      {/* Pack size: one segmented control */}
      <div className="mt-6">
        <p className="mb-2 text-sm font-semibold">Pack size</p>
        <div
          role="radiogroup"
          aria-label="Pack size"
          className="grid gap-1 rounded-full p-1"
          style={{ background: tint, gridTemplateColumns: `repeat(${Math.max(1, p.packs.length)}, minmax(0, 1fr))` }}
        >
          {p.packs.map(({ cans: n, label }) => {
            const on = pack === n;
            const short = p.stock < n;
            return (
              <button
                key={n}
                role="radio"
                aria-checked={on}
                disabled={short}
                title={short ? `Not enough cans left for ${label}` : label}
                onClick={() => setPack(n)}
                className="h-11 rounded-full text-sm font-bold transition-colors duration-300 disabled:cursor-not-allowed disabled:line-through disabled:opacity-40"
                style={on ? { background: deep, color: soft } : undefined}
              >
                {n} cans
              </button>
            );
          })}
        </div>
      </div>

      {/* Quantity + add */}
      <div className="mt-5 flex gap-3">
        <div
          className="flex h-14 shrink-0 items-center rounded-full"
          style={{ border: `1px solid ${line}` }}
        >
          <button
            aria-label="Decrease quantity"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty === 1}
            className="h-full w-12 rounded-l-full text-xl disabled:opacity-30"
          >
            −
          </button>
          <span className="w-6 text-center font-bold tabular-nums" aria-live="polite">
            {qty}
          </span>
          <button
            aria-label="Increase quantity"
            onClick={() => setQty((q) => Math.min(20, q + 1))}
            className="h-full w-12 rounded-r-full text-xl"
          >
            +
          </button>
        </div>
        <button
          onClick={() => add({ slug: p.slug, pack }, qty)}
          disabled={out}
          className="h-14 flex-1 rounded-full text-base font-bold transition-transform duration-300 hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
          style={{ background: deep, color: soft }}
        >
          {out ? "Sold out" : "Add to cart"}
        </button>
      </div>

      <p className="mt-4 text-center text-xs opacity-65">
        Delivered in {cities.map((c) => c.name).join(" & ")}. Pay by UPI, card or netbanking at checkout.
      </p>
    </div>
  );
}
