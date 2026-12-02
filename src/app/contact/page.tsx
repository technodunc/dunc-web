import type { Metadata } from "next";
import { legal } from "@/lib/legal";
import { site, whatsappLink } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Talk to DUNC on WhatsApp: first sips, retail, partnerships and general enquiries.",
  alternates: { canonical: "/contact" },
};

export default function Contact() {
  const c = legal.contact;
  return (
    <div className="intro px-6 pb-24 pt-32 md:pt-40">
      <div className="mx-auto max-w-5xl">
        <p className="fade text-xs font-bold uppercase tracking-[0.3em] text-stone">Contact</p>
        <h1 className="display mt-3 text-7xl md:text-9xl">
          <span className="line">
            <span>{c.title}</span>
          </span>
        </h1>
        <p className="fade mt-6 max-w-xl text-lg leading-relaxed" style={{ "--i": 2 } as React.CSSProperties}>
          {c.intro}
        </p>
        <div className="mt-12 grid gap-4 md:grid-cols-2">
          {c.cards.map((card, i) => (
            <a
              key={card.title}
              href={whatsappLink(`Hi DUNC, I'm writing about: ${card.title}.`)}
              target="_blank"
              rel="noopener noreferrer"
              data-reveal
              data-delay={i * 0.08}
              className="group flex flex-col rounded-[2rem] border-2 border-ink p-7 transition-colors duration-500 hover:bg-ink hover:text-cream"
            >
              <span className="display text-2xl text-gold">{String(i + 1).padStart(2, "0")}</span>
              <span className="display mt-8 text-4xl md:text-5xl">{card.title}</span>
              <span className="mt-3 opacity-75">{card.body}</span>
              <span className="mt-8 font-bold">
                WhatsApp · +{site.whatsapp.replace(/^(\d{2})(\d{3})(\d{4})(\d{3})$/, "$1 $2 $3 $4")}{" "}
                <span className="inline-block transition-transform duration-300 group-hover:translate-x-1">→</span>
              </span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
