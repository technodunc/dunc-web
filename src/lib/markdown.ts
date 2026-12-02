import {
  products,
  getProduct,
  ingredients,
  PACKS,
  packPrice,
  inr,
  SUBSCRIBE_DISCOUNT,
} from "./products";
import { site, steps, faqs } from "./site";

const productBlock = (slug: string) => {
  const p = getProduct(slug)!;
  return `## ${p.name}

${p.tagline} ${p.description}

- Format: 250 ml can
- Notes: ${p.tags.join(", ")}
- Serve: ${p.serve}
- Page: ${site.url}/shop/${p.slug}`;
};

const orderBlock = `## How to order

Order online at ${site.url}/shop. Add cans to the cart, then pay at ${site.url}/checkout. Delivery in ${site.cities.join(" and ")}.

Packs: ${PACKS.map((n) => `${n} cans (${inr(packPrice(n))})`).join(", ")}. Subscribe and save ${SUBSCRIBE_DISCOUNT * 100}%.`;

export function markdownFor(path: string): string | null {
  const clean = path.replace(/^\/+|\/+$/g, "");

  if (clean === "" || clean === "index") {
    return `# DUNC — Sparkling Kombucha

Small-batch kombucha brewed with real tea, botanicals and fruit. Lightly sparkling, less than 4 g sugar per 250 ml can, nothing artificial. Brewed in India.

${products.map((p) => productBlock(p.slug)).join("\n\n")}

## How it is made

${steps.map((s, i) => `${i + 1}. **${s.title}.** ${s.body}`).join("\n")}

${orderBlock}

## FAQ

${faqs.map((f) => `**${f.q}** ${f.a}`).join("\n\n")}

DUNC makes no medical, therapeutic or curative claims.
`;
  }

  if (clean === "shop") {
    return `# Shop DUNC

Three flavours, each in a 250 ml can.

${products.map((p) => productBlock(p.slug)).join("\n\n")}

${orderBlock}
`;
  }

  const m = clean.match(/^shop\/([a-z-]+)$/);
  const p = m && getProduct(m[1]);
  if (p) {
    return `# ${p.name} Kombucha — DUNC

${p.tagline}

${p.description}

- Format: 250 ml can
- Notes: ${p.tags.join(", ")}
- Sugar: less than 4 g per 250 ml serve
- Serve: ${p.serve}

## Ingredients

${ingredients(p)}

${orderBlock}

## Other flavours

${products
  .filter((o) => o.slug !== p.slug)
  .map((o) => `- [${o.name}](${site.url}/shop/${o.slug}): ${o.tagline}`)
  .join("\n")}
`;
  }

  return null;
}
