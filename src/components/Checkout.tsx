"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { keyOf, useCart } from "./Cart";
import { useCities, useGetProduct } from "./CatalogProvider";
import { shippingSchema, totals, type Shipping } from "@/lib/checkout";
import { FREE_SHIPPING_AT, inr, packPrice } from "@/lib/products";

type Field = keyof Shipping;
type Errors = Partial<Record<Field, string>>;

type RazorpayResult = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};
type RazorpayCtor = new (options: Record<string, unknown>) => { open: () => void };

const loadRazorpay = () =>
  new Promise<RazorpayCtor | null>((resolve) => {
    const w = window as unknown as { Razorpay?: RazorpayCtor };
    if (w.Razorpay) return resolve(w.Razorpay);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(w.Razorpay ?? null);
    s.onerror = () => resolve(null);
    document.body.appendChild(s);
  });

const EMPTY: Record<Field, string> = {
  email: "",
  phone: "",
  name: "",
  address1: "",
  address2: "",
  city: "",
  pincode: "",
  notes: "",
};

/**
 * One-page checkout: contact, delivery address, order summary, then pay.
 * No account needed. Details are checked with zod before anything is sent;
 * the server checks them again and sets the amount.
 */
export function Checkout() {
  const { items, setQty, clear } = useCart();
  const getProduct = useGetProduct();
  const cities = useCities();
  const router = useRouter();
  const [v, setV] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNoticeText] = useState<string | null>(null);
  // Problems show beside the Pay button and as a toast, so they are seen wherever the page is scrolled.
  const setNotice = (message: string | null) => {
    setNoticeText(message);
    if (message) toast.error(message);
  };
  const [coupon, setCoupon] = useState<{ code: string; percent: number } | null>(null);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);

  const applyCoupon = async () => {
    if (!code.trim()) return;
    setChecking(true);
    try {
      const res = await fetch("/api/checkout/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const body = await res.json();
      if (res.ok) {
        setCoupon({ code: body.code, percent: body.percent });
        setCode("");
        toast.success(`${body.code} applied: ${body.percent}% off your cans.`);
      } else {
        toast.error(body.message ?? "That code could not be checked. Try again.");
      }
    } catch {
      toast.error("That code could not be checked. Try again.");
    } finally {
      setChecking(false);
    }
  };
  const [ready, setReady] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  // The cart loads from the browser a moment after the page; wait for it
  // before deciding the cart is empty.
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 200);
    return () => clearTimeout(t);
  }, []);

  const t = totals(items, getProduct, coupon?.percent ?? 0);
  const count = items.reduce((n, i) => n + i.qty, 0);
  const set = (k: Field) => (e: { target: { value: string } }) =>
    setV((cur) => ({ ...cur, [k]: e.target.value }));

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const parsed = shippingSchema(cities).safeParse(v);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const k = issue.path[0] as Field;
        if (!next[k]) next[k] = issue.message;
      }
      setErrors(next);
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus(),
      );
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const res = await fetch("/api/checkout/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, shipping: parsed.data, coupon: coupon?.code }),
      });
      const order = await res.json();
      if (!res.ok) {
        if (order.error === "coupon") setCoupon(null);
        setNotice(
          order.error === "not_configured"
            ? "Online payment is not switched on yet. The Razorpay keys still need to be added to this site."
            : order.error === "coupon"
              ? `${order.message ?? "That coupon can no longer be used."} It has been removed; check the total and pay again.`
            : order.error === "out_of_stock"
              ? `We do not have that many cans of ${order.name} left. Reduce the quantity and try again.`
              : "We could not start the payment. Check your details and try again.",
        );
        return;
      }
      const Razorpay = await loadRazorpay();
      if (!Razorpay) {
        setNotice("The payment window could not load. Check your connection and try again.");
        return;
      }
      new Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: "DUNC",
        description: `${count} pack${count === 1 ? "" : "s"} of sparkling kombucha`,
        prefill: {
          name: parsed.data.name,
          email: parsed.data.email,
          contact: `+91${parsed.data.phone}`,
        },
        theme: { color: "#14110e" },
        handler: async (r: RazorpayResult) => {
          const check = await fetch("/api/checkout/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderId: order.orderId,
              token: order.token,
              razorpay_payment_id: r.razorpay_payment_id,
              razorpay_signature: r.razorpay_signature,
            }),
          });
          if (check.ok) {
            clear();
            router.push(`/checkout/success?order=${encodeURIComponent(order.orderId)}`);
          } else {
            setNotice(
              "Your payment went through but we could not confirm it. Do not pay again. Contact us with your payment reference.",
            );
          }
        },
      }).open();
    } catch {
      setNotice("Something went wrong starting the payment. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (ready && items.length === 0) {
    return (
      <div className="rounded-[2rem] border border-dashed border-ink/25 px-6 py-20 text-center">
        <p className="display text-5xl">Your cart is empty.</p>
        <p className="mt-2 text-stone">Pick a flavour and it will show up here.</p>
        <Link href="/shop" className="mt-6 inline-block rounded-full bg-ink px-7 py-4 font-bold text-cream">
          Shop the cans
        </Link>
      </div>
    );
  }

  const input =
    "h-13 w-full rounded-2xl border border-ink/20 bg-paper px-4 py-3.5 text-base outline-none transition-colors placeholder:text-stone focus:border-ink aria-[invalid=true]:border-red-600";
  const row = (
    k: Field,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
    hint?: string,
  ) => (
    <label className="block">
      <span className="mb-1.5 flex justify-between text-sm font-semibold">
        {label}
        {hint && <span className="font-normal text-stone">{hint}</span>}
      </span>
      <input
        value={v[k]}
        onChange={set(k)}
        aria-invalid={!!errors[k]}
        aria-describedby={errors[k] ? `co-${k}-err` : undefined}
        className={input}
        {...props}
      />
      {errors[k] && (
        <span id={`co-${k}-err`} className="mt-1.5 block text-sm font-semibold text-red-700">
          {errors[k]}
        </span>
      )}
    </label>
  );
  const state = cities.find((c) => c.name === v.city)?.state ?? "";

  return (
    <div className="grid gap-10 lg:grid-cols-[1.25fr_1fr] lg:gap-14">
      {/* Details */}
      <form ref={form} onSubmit={pay} noValidate className="min-w-0 space-y-10">
        <section>
          <h2 className="display text-4xl">
            <span className="mr-3 text-gold">01</span>Contact
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {row("email", "Email", { type: "email", autoComplete: "email", inputMode: "email", placeholder: "you@example.com" })}
            {row("phone", "Mobile number", { type: "tel", autoComplete: "tel-national", inputMode: "numeric", maxLength: 10, placeholder: "10 digits" }, "For delivery updates")}
          </div>
        </section>

        <section>
          <h2 className="display text-4xl">
            <span className="mr-3 text-gold">02</span>Delivery
          </h2>
          <div className="mt-5 grid gap-4">
            {row("name", "Full name", { autoComplete: "name" })}
            {row("address1", "House or flat, street", { autoComplete: "address-line1" })}
            {row("address2", "Area, landmark", { autoComplete: "address-line2" }, "Optional")}
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">City</span>
                <select
                  value={v.city}
                  onChange={set("city")}
                  autoComplete="address-level2"
                  aria-invalid={!!errors.city}
                  aria-describedby={errors.city ? "co-city-err" : undefined}
                  className={`${input} cursor-pointer`}
                >
                  <option value="" disabled>
                    Choose
                  </option>
                  {cities.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {errors.city && (
                  <span id="co-city-err" className="mt-1.5 block text-sm font-semibold text-red-700">
                    {errors.city}
                  </span>
                )}
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold">State</span>
                <input value={state} readOnly tabIndex={-1} placeholder="Set by city" className={`${input} bg-ink/5 text-stone`} />
              </label>
              {row("pincode", "PIN code", { autoComplete: "postal-code", inputMode: "numeric", maxLength: 6 })}
            </div>
            {row("notes", "Delivery note", { placeholder: "Gate code, best time to deliver" }, "Optional")}
          </div>
          <p className="mt-3 text-sm text-stone">We deliver in Bengaluru and Jalandhar for now.</p>
        </section>

        <section>
          <h2 className="display text-4xl">
            <span className="mr-3 text-gold">03</span>Payment
          </h2>
          <p className="mt-3 text-stone">
            You pay on Razorpay&apos;s secure window: UPI, cards, netbanking or wallets. We never see your card details.
          </p>
          {notice && (
            <p role="alert" className="mt-4 rounded-2xl bg-ink px-5 py-4 font-semibold text-cream">
              {notice}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || items.length === 0}
            className="mt-5 flex h-16 w-full items-center justify-center gap-3 rounded-full bg-ink text-lg font-bold text-cream transition hover:bg-gold hover:text-ink disabled:opacity-60"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            {busy ? "Starting payment…" : `Pay ${inr(t.total)} with Razorpay`}
          </button>
          <p className="mt-3 text-center text-xs text-stone">
            By paying you agree to our{" "}
            <Link href="/terms" className="underline underline-offset-2">Terms</Link> and{" "}
            <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
          </p>
        </section>
      </form>

      {/* Summary */}
      <aside className="order-first min-w-0 lg:order-none">
        <div className="rounded-[1.75rem] border border-ink/15 bg-paper p-5 md:p-7 lg:sticky lg:top-28">
          <h2 className="display text-4xl">Your order</h2>
          <ul className="mt-4">
            {items.map((i) => {
              const p = getProduct(i.slug)!;
              const k = keyOf(i);
              return (
                <li key={k} className="flex gap-4 border-t border-ink/10 py-4">
                  <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded-xl" style={{ background: p.colors.bg }}>
                    <Image src={p.image} alt="" fill sizes="56px" className="object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{p.name}</p>
                    <p className="text-sm text-stone">
                      {getProduct(i.slug)?.packs.find((k) => k.cans === i.pack)?.label ?? `${i.pack} cans`}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center rounded-full border border-ink/20">
                        <button type="button" aria-label={`One fewer ${p.name}`} onClick={() => setQty(k, i.qty - 1)} className="h-9 w-9">
                          −
                        </button>
                        <span className="w-6 text-center text-sm font-semibold tabular-nums">{i.qty}</span>
                        <button type="button" aria-label={`One more ${p.name}`} onClick={() => setQty(k, i.qty + 1)} className="h-9 w-9">
                          +
                        </button>
                      </div>
                      <p className="font-bold tabular-nums">{inr(i.qty * packPrice(p, i.pack))}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-ink/10 py-4">
            {coupon ? (
              <p className="flex items-center justify-between gap-3 text-sm">
                <span>
                  Coupon <span className="font-bold">{coupon.code}</span> · {coupon.percent}% off
                </span>
                <button type="button" onClick={() => setCoupon(null)} className="font-semibold underline">
                  Remove
                </button>
              </p>
            ) : (
              <div className="flex gap-2">
                <label className="min-w-0 flex-1">
                  <span className="sr-only">Coupon code</span>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        applyCoupon();
                      }
                    }}
                    placeholder="Coupon code"
                    autoCapitalize="characters"
                    autoComplete="off"
                    maxLength={20}
                    className="h-11 w-full rounded-full border border-ink/20 bg-paper px-4 text-sm uppercase outline-none placeholder:normal-case placeholder:text-stone focus:border-ink"
                  />
                </label>
                <button
                  type="button"
                  onClick={applyCoupon}
                  disabled={checking || !code.trim()}
                  className="h-11 rounded-full border border-ink px-5 text-sm font-bold disabled:opacity-40"
                >
                  {checking ? "Checking" : "Apply"}
                </button>
              </div>
            )}
          </div>
          <dl className="space-y-2 border-t border-ink/10 pt-4 text-sm">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{inr(t.subtotal)}</dd>
            </div>
            {t.discount > 0 && (
              <div className="flex justify-between">
                <dt>Coupon {coupon?.code}</dt>
                <dd className="tabular-nums">−{inr(t.discount)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt>Delivery</dt>
              <dd className="tabular-nums">{t.delivery ? inr(t.delivery) : "Free"}</dd>
            </div>
            {t.delivery > 0 && (
              <p className="text-stone">
                Add {inr(FREE_SHIPPING_AT - (t.subtotal - t.discount))} more for free delivery.
              </p>
            )}
          </dl>
          <div className="mt-4 flex items-baseline justify-between border-t-2 border-ink pt-4">
            <span className="font-bold">Total</span>
            <span className="display text-5xl tabular-nums">{inr(t.total)}</span>
          </div>
          <p className="mt-1 text-right text-xs text-stone">Inclusive of all taxes</p>
        </div>
      </aside>
    </div>
  );
}
