import type { Metadata } from "next";
import Link from "next/link";
import { Checkout } from "@/components/Checkout";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Delivery details and payment for your DUNC order.",
  robots: { index: false },
};

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-5 pb-24 pt-32 md:px-10 md:pt-40">
      <Link href="/shop" className="text-sm font-semibold text-stone underline-offset-4 hover:underline">
        ← Keep shopping
      </Link>
      <h1 className="display mt-3 text-6xl md:text-8xl">Checkout.</h1>
      <div className="mt-10">
        <Checkout />
      </div>
    </div>
  );
}
