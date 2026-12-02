"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import { keyOf, useCart } from "./Cart";
import {
  FREE_SHIPPING_AT,
  inr,
  packPrice,
} from "@/lib/products";
import { useGetProduct } from "./CatalogProvider";

export function CartDrawer() {
  const getProduct = useGetProduct();
  const { items, total, open, setOpen, setQty } = useCart();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  const left = Math.max(0, FREE_SHIPPING_AT - total);
  const pct = Math.min(100, (total / FREE_SHIPPING_AT) * 100);

  return (
    <div
      className={`fixed inset-0 z-[70] ${open ? "" : "pointer-events-none"}`}
      aria-hidden={!open}
    >
      <div
        onClick={() => setOpen(false)}
        className={`absolute inset-0 bg-ink/50 backdrop-blur-sm transition-opacity duration-500 ${open ? "opacity-100" : "opacity-0"}`}
      />
      <aside
        role="dialog"
        aria-label="Cart"
        data-lenis-prevent
        className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-paper shadow-2xl transition-transform duration-[600ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <header className="flex items-center justify-between border-b border-ink/10 px-6 py-5">
          <h2 className="display text-4xl">Your cart</h2>
          <button
            onClick={() => setOpen(false)}
            className="rounded-full border border-ink/20 px-4 py-1.5 text-sm font-semibold hover:bg-ink hover:text-cream"
          >
            Close
          </button>
        </header>

        <div className="border-b border-ink/10 px-6 py-4">
          <p className="text-sm font-semibold">
            {left > 0
              ? `You are ${inr(left)} away from free delivery.`
              : "Free delivery unlocked."}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/10">
            <div
              className="h-full rounded-full bg-gold transition-[width] duration-700 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6">
          {items.length === 0 && (
            <p className="py-16 text-center text-stone">
              Nothing here yet. Pick a mood.
            </p>
          )}
          {items.map((i) => {
            const p = getProduct(i.slug)!;
            const k = keyOf(i);
            return (
              <div key={k} className="flex gap-4 border-b border-ink/10 py-5">
                <div
                  className="relative h-24 w-16 shrink-0 overflow-hidden rounded-xl"
                  style={{ background: p.colors.bg }}
                >
                  <Image
                    src={p.image}
                    alt=""
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                </div>
                <div className="flex-1">
                  <p className="font-bold">{p.name}</p>
                  <p className="text-sm text-stone">
                    {i.pack} cans ·{" "}
                    {i.subscribe ? "Delivery every 4 weeks" : "One-time"}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center rounded-full border border-ink/20">
                      <button
                        aria-label="Decrease"
                        onClick={() => setQty(k, i.qty - 1)}
                        className="h-10 w-10"
                      >
                        −
                      </button>
                      <span className="w-6 text-center text-sm font-semibold">
                        {i.qty}
                      </span>
                      <button
                        aria-label="Increase"
                        onClick={() => setQty(k, i.qty + 1)}
                        className="h-10 w-10"
                      >
                        +
                      </button>
                    </div>
                    <p className="font-bold">
                      {inr(i.qty * packPrice(p.price, i.pack, i.subscribe))}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <footer className="border-t border-ink/10 px-6 py-5">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-stone">Subtotal</span>
            <span className="display text-4xl">{inr(total)}</span>
          </div>
          {items.length ? (
            <Link
              href="/checkout"
              onClick={() => setOpen(false)}
              className="mt-4 flex items-center justify-center gap-2 rounded-full bg-ink py-4 font-bold text-cream transition hover:bg-gold hover:text-ink"
            >
              Checkout
              <span aria-hidden>→</span>
            </Link>
          ) : (
            <span className="mt-4 block cursor-not-allowed rounded-full bg-ink/10 py-4 text-center font-bold text-stone">
              Checkout
            </span>
          )}
          <p className="mt-3 text-center text-xs text-stone">
            Delivery and payment on the next step. Bengaluru and Jalandhar.
          </p>
        </footer>
      </aside>
    </div>
  );
}
