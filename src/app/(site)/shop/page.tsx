import type { Metadata } from "next";
import { ShopBrowser } from "@/components/ShopBrowser";
import { getCities, getProducts } from "@/lib/catalog";
import { PACKS, SUBSCRIBE_DISCOUNT } from "@/lib/products";

export const metadata: Metadata = {
  title: "Shop",
  description:
    "Shop DUNC sparkling kombucha: Mint Mojito, Passion Fruit and Spiced Jamun in 250 ml cans.",
  alternates: { canonical: "/shop", types: { "text/markdown": "/shop.md" } },
};

const facts = [
  ["250 ml", "per can"],
  ["< 4 g", "sugar per can"],
  [`${PACKS.join(" / ")}`, "cans per pack"],
  [`${SUBSCRIBE_DISCOUNT * 100}%`, "off when you subscribe"],
];

export default async function Shop() {
  const [products, cities] = await Promise.all([getProducts(), getCities()]);
  return (
    <div className="intro px-4 pb-24 pt-28 md:px-6 md:pt-36">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <h1 className="display text-7xl md:text-8xl">
            <span className="line">
              <span>
                Shop<span className="text-gold">.</span>
              </span>
            </span>
          </h1>
          <p className="fade max-w-sm pb-2 text-stone md:text-right">
            {products.length} flavours in 250 ml cans. Delivered in{" "}
            {cities.map((c) => c.name).join(" & ")}.
          </p>
        </div>

        <div className="fade mt-8" style={{ "--i": 2 } as React.CSSProperties}>
          <ShopBrowser />
        </div>

        <dl className="mt-16 grid grid-cols-2 gap-y-10 border-y-2 border-ink py-10 md:grid-cols-4">
          {facts.map(([n, l], i) => (
            <div key={l} data-reveal data-delay={i * 0.08} className="text-center">
              <dt className="display text-6xl md:text-7xl">{n}</dt>
              <dd className="mt-2 text-sm font-semibold uppercase tracking-widest text-stone">
                {l}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
