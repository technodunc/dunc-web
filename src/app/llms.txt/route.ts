import { getCities, getProducts } from "@/lib/catalog";
import { site } from "@/lib/site";

export async function GET() {
  const [products, cities] = await Promise.all([getProducts(), getCities()]);
  const body = `# DUNC

> Small-batch sparkling kombucha brewed in India with real tea, botanicals and fruit. ${products.length} flavours in 250 ml cans, less than 4 g sugar each. Order online with delivery in ${cities.map((c) => c.name).join(" and ")}.

Every page has a markdown twin. Add \`.md\` to the URL, or send \`Accept: text/markdown\`.

## Pages

- [Home](${site.url}/index.md): the brand, the flavours, how it is made, FAQ
- [Shop](${site.url}/shop.md): all flavours, pack sizes and how to order

## Flavours

${products
  .map(
    (p) =>
      `- [${p.name}](${site.url}/shop/${p.slug}.md): ${p.tagline} ${p.description}`,
  )
  .join("\n")}

## Contact

- [WhatsApp](https://wa.me/${site.whatsapp}): enquiries
- [Instagram](${site.instagram})
- [YouTube](${site.youtube})
`;
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
