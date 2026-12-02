"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "./Cart";
import {
  PACKS,
  ingredients,
  inr,
  packPrice,
} from "@/lib/products";
import { useCities, useGetProduct, useProducts } from "./CatalogProvider";
import { site } from "@/lib/site";

type Tool = {
  name: string;
  description: string;
  inputSchema: object;
  execute: (args: Record<string, unknown>) => unknown;
};
type ModelContext = {
  registerTool?: (t: Tool) => unknown;
  unregisterTool?: (name: string) => void;
};

const text = (data: unknown) => ({
  content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
});

// WebMCP: exposes the store to in-browser AI agents through
// navigator.modelContext. Does nothing in browsers without it.
export function WebMCP() {
  const cart = useCart();
  const products = useProducts();
  const getProduct = useGetProduct();
  const cities = useCities();
  const router = useRouter();
  const ref = useRef(cart);
  useEffect(() => {
    ref.current = cart;
  }, [cart]);

  useEffect(() => {
    const mc = (navigator as Navigator & { modelContext?: ModelContext })
      .modelContext;
    if (!mc?.registerTool) return;

    const slugs = products.map((p) => p.slug);
    const tools: Tool[] = [
      {
        name: "list_flavours",
        description:
          "List the DUNC kombucha flavours with taste notes, pack sizes and prices.",
        inputSchema: { type: "object", properties: {} },
        execute: () =>
          text({
            flavours: products.map((p) => ({
              slug: p.slug,
              name: p.name,
              tagline: p.tagline,
              description: p.description,
              notes: p.tags,
              url: `${site.url}/shop/${p.slug}`,
              prices: PACKS.map((n) => ({ cans: n, price: inr(packPrice(p.price, n)) })),
            })),
            packs: [...PACKS],
            delivery_cities: cities.map((c) => c.name),
          }),
      },
      {
        name: "get_flavour",
        description:
          "Get full details for one flavour: description, ingredients and serving advice.",
        inputSchema: {
          type: "object",
          properties: { slug: { type: "string", enum: slugs } },
          required: ["slug"],
        },
        execute: ({ slug }) => {
          const p = getProduct(String(slug));
          if (!p) return text({ error: "Unknown flavour", valid: slugs });
          return text({ ...p, ingredients: ingredients(p), format: "250 ml can" });
        },
      },
      {
        name: "add_to_cart",
        description:
          "Add a pack of one flavour to the cart. Opens the cart drawer for the user.",
        inputSchema: {
          type: "object",
          properties: {
            slug: { type: "string", enum: slugs },
            pack: { type: "number", enum: [...PACKS] },
            quantity: { type: "number", minimum: 1, maximum: 20 },
            subscribe: {
              type: "boolean",
              description: "Deliver every 4 weeks at a discount",
            },
          },
          required: ["slug"],
        },
        execute: ({ slug, pack, quantity, subscribe }) => {
          const p = getProduct(String(slug));
          const size = PACKS.includes(Number(pack) as (typeof PACKS)[number])
            ? Number(pack)
            : PACKS[0];
          const qty = Math.min(20, Math.max(1, Math.floor(Number(quantity) || 1)));
          if (!p) return text({ error: "Unknown flavour", valid: slugs });
          ref.current.add({ slug: p.slug, pack: size, subscribe: !!subscribe }, qty);
          return text({ added: `${qty} × ${p.name}, ${size} cans` });
        },
      },
      {
        name: "view_cart",
        description: "Read the cart contents, the total, and the checkout link.",
        inputSchema: { type: "object", properties: {} },
        execute: () => {
          const c = ref.current;
          const lines = c.items.map((i) => ({
            flavour: getProduct(i.slug)?.name,
            pack: i.pack,
            quantity: i.qty,
            subscribe: i.subscribe,
            line_total: inr(i.qty * packPrice(getProduct(i.slug)?.price ?? 0, i.pack, i.subscribe)),
          }));
          return text({
            items: lines,
            total: inr(c.total),
            checkout_url: lines.length ? `${site.url}/checkout` : null,
            note: "The user enters delivery details and pays themselves on the checkout page.",
          });
        },
      },
      {
        name: "open_flavour_page",
        description: "Take the user to a flavour's page.",
        inputSchema: {
          type: "object",
          properties: { slug: { type: "string", enum: slugs } },
          required: ["slug"],
        },
        execute: ({ slug }) => {
          if (!getProduct(String(slug)))
            return text({ error: "Unknown flavour", valid: slugs });
          router.push(`/shop/${slug}`);
          return text({ navigated: `/shop/${slug}` });
        },
      },
    ];

    tools.forEach((t) => {
      try {
        mc.registerTool!(t);
      } catch {}
    });
    return () =>
      tools.forEach((t) => {
        try {
          mc.unregisterTool?.(t.name);
        } catch {}
      });
  }, [router, products, getProduct, cities]);

  return null;
}
