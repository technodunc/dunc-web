"use client";

import { useState } from "react";
import { useCart } from "./Cart";
import {
  PACKS,
  SUBSCRIBE_DISCOUNT,
  inr,
  packPrice,
  soldOut,
  type Product,
} from "@/lib/products";
import { useCities } from "./CatalogProvider";

// The purchase panel on a flavour page: price, pack size, how often,
// quantity, add to cart. One card, light borders, one strong button.
export function BuyBox({ p }: { p: Product }) {
  const { add } = useCart();
  const cities = useCities();
  const out = soldOut(p);
  const [pack, setPack] = useState<number>(PACKS[0]);
  const [subscribe, setSubscribe] = useState(false);
  const [qty, setQty] = useState(1);
  const { deep, soft } = p.colors;

  const unit = packPrice(p.price, pack, subscribe);
  const total = qty * unit;
  const full = qty * packPrice(p.price, pack);
  const perCan = Math.round(unit / pack);
  const line = `${deep}26`; // hairline in the flavour's dark shade
  const tint = `${deep}12`;

  const plans = [
    { sub: false, title: "One-time", note: "A single delivery", price: packPrice(p.price, pack) },
    {
      sub: true,
      title: "Every 4 weeks",
      note: "A fresh pack every month",
      price: packPrice(p.price, pack, true),
    },
  ];

  return (
    <div
      className="rounded-[1.75rem] p-5 md:p-6"
      style={{ background: "rgba(255,255,255,0.55)", border: `1px solid ${line}` }}
    >
      {/* Price */}
      <div className="flex items-end justify-between gap-4">
        <p className="flex items-baseline gap-3">
          <span className="display text-6xl tabular-nums">{inr(total)}</span>
          {subscribe && (
            <span className="text-base tabular-nums line-through opacity-50">
              {inr(full)}
            </span>
          )}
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
          className="grid grid-cols-3 gap-1 rounded-full p-1"
          style={{ background: tint }}
        >
          {PACKS.map((n) => {
            const on = pack === n;
            return (
              <button
                key={n}
                role="radio"
                aria-checked={on}
                onClick={() => setPack(n)}
                className="h-11 rounded-full text-sm font-bold transition-colors duration-300"
                style={on ? { background: deep, color: soft } : undefined}
              >
                {n} cans
              </button>
            );
          })}
        </div>
      </div>

      {/* How often: two radio rows */}
      <div className="mt-5">
        <p className="mb-2 text-sm font-semibold">How often</p>
        <div
          role="radiogroup"
          aria-label="How often"
          className="overflow-hidden rounded-2xl"
          style={{ border: `1px solid ${line}` }}
        >
          {plans.map((o, i) => {
            const on = subscribe === o.sub;
            return (
              <button
                key={o.title}
                role="radio"
                aria-checked={on}
                onClick={() => setSubscribe(o.sub)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors duration-300"
                style={{
                  background: on ? tint : "transparent",
                  borderTop: i ? `1px solid ${line}` : undefined,
                }}
              >
                <span
                  className="grid h-5 w-5 shrink-0 place-items-center rounded-full border-2"
                  style={{ borderColor: deep }}
                  aria-hidden
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full transition-transform duration-300 ${on ? "scale-100" : "scale-0"}`}
                    style={{ background: deep }}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-bold">
                    {o.title}
                    {o.sub && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide"
                        style={{ background: deep, color: soft }}
                      >
                        Save {SUBSCRIBE_DISCOUNT * 100}%
                      </span>
                    )}
                  </span>
                  <span className="block text-sm opacity-65">{o.note}</span>
                </span>
                <span className="font-bold tabular-nums">{inr(o.price)}</span>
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
          onClick={() => add({ slug: p.slug, pack, subscribe }, qty)}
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
