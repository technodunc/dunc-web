import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Can3D } from "@/components/Can3D";
import { HeroGarnish } from "@/components/HeroGarnish";
import { Reviews } from "@/components/Reviews";
import { ProductInfo } from "@/components/ProductInfo";
import FeatureDialog from "@/components/annnimate/feature-dialog";
import { BuyBox } from "@/components/BuyBox";
import { ProductCard } from "@/components/ProductCard";
import { getProduct, getProducts, getReviews } from "@/lib/catalog";
import { asset } from "@/lib/storage";

type Props = { params: Promise<{ slug: string }> };

// Two photos for each flavour's story dialog, in that flavour's colours.
const storyImages: Record<string, { src: string; alt: string }[]> = {
  "mint-mojito": [
    { src: asset("steps/flavour.webp"), alt: "Cut lime, mint leaves and ice" },
    { src: asset("steps/time.webp"), alt: "Fine bubbles rising through green" },
  ],
  "passion-fruit": [
    { src: asset("steps/brew.webp"), alt: "Amber liquid splashing" },
    { src: asset("steps/seal.webp"), alt: "Top of a sealed DUNC can" },
  ],
  "spiced-jamun": [
    { src: asset("steps/tea.webp"), alt: "Jamun and green leaves on a wet surface" },
    { src: asset("steps/seal.webp"), alt: "Top of a sealed DUNC can" },
  ],
};

// Known flavours are built ahead of time; one added later in the admin
// portal is rendered on its first visit and cached from then on.
export const generateStaticParams = async () =>
  (await getProducts()).map((p) => ({ slug: p.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return {};
  return {
    title: `${p.name} Kombucha`,
    description: `${p.tagline} ${p.description}`,
    alternates: {
      canonical: `/shop/${p.slug}`,
      types: { "text/markdown": `/shop/${p.slug}.md` },
    },
    openGraph: { images: [p.image] },
  };
}

export default async function Flavour({ params }: Props) {
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  const [products, reviews] = await Promise.all([getProducts(), getReviews(p.id)]);
  const { bg, deep, soft } = p.colors;


  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `DUNC ${p.name} Kombucha`,
    description: p.description,
    image: p.image,
    brand: { "@type": "Brand", name: "DUNC" },
    category: "Kombucha",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <section className="intro" style={{ background: soft, color: deep }}>
        <div className="mx-auto grid max-w-7xl md:grid-cols-2">
          {/* Live 3D can: sticky on desktop while the details scroll */}
          <div
            className="dunc-garnish-scope relative h-[62svh] overflow-hidden py-8 md:sticky md:top-0 md:h-screen md:py-24"
            style={{ background: bg }}
          >
            <HeroGarnish slug={p.slug} layer="back" />
            <div className="relative z-[3] h-full">
              <Can3D p={p} spin={0.35} start={-0.3} />
            </div>
            <HeroGarnish slug={p.slug} layer="front" />
          </div>

          <div className="min-w-0 px-6 pb-20 pt-10 md:px-14 md:pt-40">
            <p className="fade text-xs font-bold uppercase tracking-[0.3em] opacity-70">
              Sparkling kombucha · 250 ml
            </p>
            <h1 className="display mt-3 text-[23vw] md:text-[10vw]">
              {p.name.split(" ").map((w, i) => (
                <span key={w} className="line" style={{ "--i": i } as React.CSSProperties}>
                  <span>{w}</span>
                </span>
              ))}
            </h1>
            <p className="fade mt-4 font-serif text-2xl italic md:text-3xl" style={{ "--i": 3 } as React.CSSProperties}>
              {p.tagline}
            </p>
            <p className="fade mt-4 max-w-md text-lg" style={{ "--i": 4 } as React.CSSProperties}>
              {p.description}
            </p>
            <div className="fade mt-8" style={{ "--i": 5 } as React.CSSProperties}>
              <ProductInfo p={p} />
            </div>

            <div className="fade mt-8 max-w-xl" style={{ "--i": 6 } as React.CSSProperties}>
              <BuyBox p={p} />
            </div>

            <p className="mt-6 text-xs opacity-60">
              DUNC makes no medical, therapeutic or curative claims.
            </p>
          </div>
        </div>
      </section>

      {/* The story behind the can: Annnimate Feature Dialog */}
      <section className="dunc-dialog px-4 pt-24 md:px-6 md:pt-32" style={{ "--fd-accent": bg } as React.CSSProperties}>
        <div className="mx-auto max-w-6xl">
          <h2 className="display mb-8 text-[13vw] md:text-[8.5vw]" data-reveal="lines">
            <span className="line"><span>Inside the can.</span></span>
          </h2>
          <FeatureDialog
            duration={0.7}
            ease="annnimate"
            label="The story"
            title={`How ${p.name} is made`}
            tileImage={{ src: p.image, alt: `DUNC ${p.name} kombucha can` }}
            sheetTitle="Brewed slow."
            sheetText={`${p.description} It starts as organic green and black tea, spends days with a live kombucha culture, and is finished with botanicals and one hero syrup.`}
            actionLabel="Close"
            mediaImages={storyImages[p.slug] ?? storyImages["mint-mojito"]}
            stats={[
              { num: "250 ml", label: "In every can" },
              { num: "< 4 g", label: "Sugar per can" },
              { num: "Days", label: "Not seconds, to brew" },
            ]}
            sheetImage={{ src: asset("moments/curious-1600.webp"), alt: "Tea poured from a patterned teapot into a cup" }}
            outro="Different doesn't need an explanation."
          />
        </div>
      </section>

      <div className="mt-24 md:mt-32">
        <Reviews p={p} reviews={reviews} />
      </div>

      <section className="px-4 py-24 md:px-6 md:py-32">
        <div className="mx-auto max-w-6xl">
          <h2 className="display mb-10 text-[13vw] md:text-[8.5vw]" data-reveal="lines">
            <span className="line"><span>Try another mood.</span></span>
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {products
              .filter((o) => o.slug !== p.slug)
              .map((o, i) => (
                <ProductCard key={o.slug} p={o} i={i} />
              ))}
          </div>
        </div>
      </section>
    </>
  );
}
