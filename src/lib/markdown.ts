import "server-only";

import { getCities, getProducts } from "./catalog";
import {
  ingredients,
  PACKS,
  packPrice,
  inr,
  SUBSCRIBE_DISCOUNT,
  type Product,
} from "./products";
import { faqs, site, steps } from "./site";

const productBlock = (p: Product) => {
  return `## ${p.name}

${p.tagline} ${p.description}

- Format: 250 ml can
- Notes: ${p.tags.join(", ")}
- Price: ${PACKS.map((n) => `${n} cans ${inr(packPrice(p.price, n))}`).join(", ")}
- Serve: ${p.serve}
- Page: ${site.url}/shop/${p.slug}`;
};

export async function markdownFor(path: string): Promise<string | null> {
  const clean = path.replace(/^\/+|\/+$/g, "");
  const [products, cities] = await Promise.all([getProducts(), getCities()]);

  const orderBlock = `## How to order

Order online at ${site.url}/shop. Add cans to the cart, then pay at ${site.url}/checkout. Delivery in ${cities.map((c) => c.name).join(" and ")}.

Packs of ${PACKS.join(", ")} cans. Subscribe and save ${SUBSCRIBE_DISCOUNT * 100}%.`;

  if (clean === "" || clean === "index") {
    return `# DUNC — Sparkling Kombucha

Small-batch kombucha brewed with real tea, botanicals and fruit. Lightly sparkling, less than 4 g sugar per 250 ml can, nothing artificial. Brewed in India.

${products.map(productBlock).join("\n\n")}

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

${products.length} flavours, each in a 250 ml can.

${products.map(productBlock).join("\n\n")}

${orderBlock}
`;
  }

  const m = clean.match(/^shop\/([a-z0-9-]+)$/);
  const p = m && products.find((x) => x.slug === m[1]);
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
