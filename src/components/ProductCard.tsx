"use client";

import Image from "next/image";
import { useState } from "react";
import Link from "next/link";
import { useCart } from "./Cart";
import { PACKS, inr, packPrice, soldOut, type Product } from "@/lib/products";

export function ProductCard({ p, i = 0 }: { p: Product; i?: number }) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const out = soldOut(p);
  return (
    <article
      data-reveal
      data-delay={i * 0.12}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-[2rem] transition-colors duration-500"
      style={{ background: p.colors.soft, color: p.colors.deep }}
    >
      <div className="relative aspect-[4/5] overflow-hidden">
        <Image
          src={p.image}
          alt={`DUNC ${p.name} kombucha, 250 ml can`}
          fill
          sizes="(min-width: 768px) 33vw, 100vw"
          className="object-cover transition-transform duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 group-hover:-rotate-2"
        />
        <span
          className="absolute left-4 top-4 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider"
          style={{ background: p.colors.deep, color: p.colors.soft }}
        >
          250 ml
        </span>
      </div>
      <div className="flex flex-1 flex-col p-6">
        <h3 className="display text-5xl md:text-6xl">
          {/* The ::after stretches this link over the whole card. */}
          <Link
            href={`/shop/${p.slug}`}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-[2rem] focus-visible:after:ring-4 focus-visible:after:ring-current"
          >
            {p.name}
          </Link>
        </h3>
        <p className="mt-2 font-serif text-lg italic">{p.tagline}</p>
        <div className="mt-6 flex items-center justify-between gap-3">
          <p className="text-sm font-semibold">
            {out ? "Sold out" : `${PACKS[0]} cans · ${inr(packPrice(p.price, PACKS[0]))}`}
          </p>
          <button
            onClick={() => {
              add({ slug: p.slug, pack: PACKS[0], subscribe: false });
              setAdded(true);
              setTimeout(() => setAdded(false), 1400);
            }}
            aria-label={out ? `${p.name} is sold out` : `Add ${PACKS[0]} cans of ${p.name} to cart`}
            disabled={out}
            className="group/add relative z-10 flex h-12 items-center rounded-full px-3.5 text-sm font-bold transition-transform duration-300 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            style={{ background: p.colors.deep, color: p.colors.soft }}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
              className="shrink-0"
            >
              {added ? (
                <path d="m5 12.5 4.500 4.500L19 7.500" />
              ) : (
                <>
                  <circle cx="9" cy="21" r="1" />
                  <circle cx="20" cy="21" r="1" />
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.610h9.720a2 2 0 0 0 2-1.610L23 6H6" />
                </>
              )}
            </svg>
            {/* The label slides out on hover or keyboard focus (0fr to 1fr). */}
            <span
              className={`grid transition-[grid-template-columns] duration-[450ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] group-hover/add:grid-cols-[1fr] group-focus-visible/add:grid-cols-[1fr] ${added ? "grid-cols-[1fr]" : "grid-cols-[0fr]"}`}
            >
              <span className="overflow-hidden whitespace-nowrap">
                <span className="block pl-2 pr-1">{added ? "Added" : "Add to cart"}</span>
              </span>
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}
