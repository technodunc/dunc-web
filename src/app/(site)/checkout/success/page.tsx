import type { Metadata } from "next";
import Link from "next/link";
import { getCities } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Order confirmed",
  robots: { index: false },
};

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order } = await searchParams;
  const cities = await getCities();
  const ref = order && /^[A-Za-z0-9_]{1,40}$/.test(order) ? order : null;
  return (
    <div className="mx-auto max-w-[760px] px-5 pb-28 pt-36 text-center md:pt-48">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gold">
        <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </div>
      <h1 className="display mt-6 text-6xl md:text-8xl">Order confirmed.</h1>
      <p className="mt-4 text-lg text-stone">
        Payment received. We are packing your cans now. We deliver in {cities.map((c) => c.name).join(" and ")}.
      </p>
      {ref && (
        <p className="mt-6 inline-block rounded-full border border-ink/20 px-5 py-2 text-sm">
          Order reference <span className="font-bold">{ref}</span>
        </p>
      )}
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Link href="/shop" className="rounded-full bg-ink px-7 py-4 font-bold text-cream transition hover:bg-gold hover:text-ink">
          Back to the shop
        </Link>
        <Link href="/contact" className="rounded-full border-2 border-ink px-7 py-4 font-bold transition hover:bg-ink hover:text-cream">
          Contact us
        </Link>
      </div>
    </div>
  );
}
