import Link from "next/link";
import { BrandIcon, type Brand } from "./BrandIcon";
import { FooterLogo } from "./FooterLogo";
import { getCities, getProducts } from "@/lib/catalog";
import { site } from "@/lib/site";

const socials: { name: Brand; label: string; href: string }[] = [
  { name: "instagram", label: "DUNC on Instagram", href: site.instagram },
  { name: "youtube", label: "DUNC on YouTube", href: site.youtube },
  { name: "whatsapp", label: "Message DUNC on WhatsApp", href: `https://wa.me/${site.whatsapp}` },
];

export async function Footer() {
  const [products, cities] = await Promise.all([getProducts(), getCities()]);
  const columns = [
  {
    title: "Shop",
    links: [
      { label: "All flavours", href: "/shop" },
      ...products.map((p) => ({ label: p.name, href: `/shop/${p.slug}`, dot: p.colors.bg })),
    ],
  },
  {
    title: "Explore",
    links: [
      { label: "Home", href: "/" },
      { label: "The flavours", href: "/#flavours" },
      { label: "How it's made", href: "/#made" },
      { label: "FAQ", href: "/#faq" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Contact", href: "/contact" },
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Terms of Use", href: "/terms" },
    ],
  },
] as { title: string; links: { label: string; href: string; dot?: string }[] }[];

  return (
    <footer className="relative overflow-hidden bg-ink text-cream" data-nav-tone="light">
      {/* The three cans, as a stripe */}
      <div className="flex h-2" aria-hidden>
        {products.map((p) => (
          <span key={p.slug} className="flex-1" style={{ background: p.colors.bg }} />
        ))}
      </div>

      {/* Headline + order */}
      <div className="mx-auto max-w-6xl px-6 pt-20 md:pt-28">
        <h2 className="display text-[19vw] md:text-[9.5vw]" data-reveal="lines">
          <span className="line">
            <span>
              Brewed slow. <span className="text-gold">Served cold.</span>
            </span>
          </span>
        </h2>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Link href="/shop" className="rounded-full bg-gold px-7 py-4 font-bold text-ink transition-transform duration-300 hover:scale-105">
            Shop the cans
          </Link>
          <Link href="/#made" className="rounded-full border-2 border-cream/40 px-7 py-4 font-bold transition-colors duration-300 hover:border-cream hover:bg-cream hover:text-ink">
            How it&apos;s made
          </Link>
        </div>
      </div>

      {/* Brand + link columns */}
      <div className="mx-auto mt-16 grid max-w-6xl gap-12 border-t border-cream/15 px-6 pt-12 md:mt-20 md:grid-cols-[1.3fr_2fr]">
        <div>
          <p className="max-w-xs font-serif text-2xl italic leading-snug">
            A different kind of refreshment. Kombucha, brewed slow and served cold.
          </p>
          <p className="mt-4 text-sm text-cream/60">
            Now pouring in {cities.map((c) => c.name).join(" & ")}.
          </p>
          <div className="mt-6 flex gap-3">
            {socials.map((s) => (
              <a
                key={s.name}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={s.label}
                title={s.label}
                className="grid h-12 w-12 place-items-center rounded-full bg-cream/10 transition duration-300 hover:-translate-y-1 hover:bg-gold hover:text-ink"
              >
                <BrandIcon name={s.name} size={20} />
              </a>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3">
          {columns.map((col) => (
            <nav key={col.title} aria-label={`${col.title} links`}>
              <p className="mb-3 text-xs font-bold uppercase tracking-widest text-gold">
                {col.title}
              </p>
              <ul>
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      className="group inline-flex min-h-11 items-center gap-2.5 text-cream/80 transition-colors hover:text-cream"
                    >
                      {l.dot && (
                        <span
                          className="h-2 w-2 rounded-full transition-transform duration-300 group-hover:scale-150"
                          style={{ background: l.dot }}
                        />
                      )}
                      <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-[position:0_100%] bg-no-repeat transition-[background-size] duration-300 group-hover:bg-[length:100%_1px]">
                        {l.label}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>

      {/* Interactive wordmark */}
      <div className="mx-auto mt-16 max-w-6xl px-4 pb-6 md:mt-24">
        <FooterLogo />
      </div>

      <div className="mx-auto flex max-w-6xl flex-col gap-2 border-t border-cream/15 px-6 py-6 text-xs text-cream/60 md:flex-row md:justify-between">
        <p>
          © 2026 DUNC™. All rights reserved. Brand owned by {site.owner}.
        </p>
        <p>DUNC makes no medical, therapeutic or curative claims.</p>
      </div>
    </footer>
  );
}
