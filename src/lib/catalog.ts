import "server-only";

import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import type { Product } from "./products";
import type { Review } from "./reviews";
import { supabaseEnv } from "./supabase/env";
import { storageUrl } from "./storage";

// Storefront reads. Everything here is public data, read without a session
// and cached until an admin change (or a sale) refreshes the matching tag.
export const TAGS = {
  catalog: "catalog",
  cities: "cities",
  reviews: "reviews",
} as const;

/** A Supabase client with no session: it can only see what the public can. */
function publicClient() {
  const { url, key } = supabaseEnv();
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Adds where the request went when it never reached Supabase at all. */
function why(message: string) {
  if (!/fetch failed/i.test(message)) return message;
  return `${message}. The server could not reach ${supabaseEnv().host}. Check that NEXT_PUBLIC_SUPABASE_URL in this environment is the project's API address (https://<project-ref>.supabase.co) and that the project is not paused`;
}

export const PRODUCT_COLUMNS =
  "id, slug, name, tagline, description, tags, profile, serve, syrup, image_path, hero_image_path, color_bg, color_deep, color_soft, can_x, can_y, can_w, can_h, status, sort_order";

export type ProductRow = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  tags: string[];
  profile: string[];
  serve: string;
  syrup: string;
  image_path: string | null;
  hero_image_path: string | null;
  color_bg: string;
  color_deep: string;
  color_soft: string;
  can_x: number;
  can_y: number;
  can_w: number;
  can_h: number;
  status: "draft" | "published";
  sort_order: number;
};

type PackRow = { id: string; product_id: string; label: string; price: number; store_pack_items: { product_id: string; cans: number }[] };

/** Database row -> the shape the storefront components use. */
export function toProduct(r: ProductRow, packRows: PackRow[] = [], sellable = 0): Product {
  // Single-flavour packs only: a pack with other flavours in it is not sold on the shop yet.
  const packs = packRows
    .filter((k) => k.product_id === r.id && k.store_pack_items.length === 1 && k.store_pack_items[0].product_id === r.id)
    .map((k) => ({ id: k.id, cans: k.store_pack_items[0].cans, label: k.label, price: k.price }))
    .sort((a, b) => a.cans - b.cans)
    .filter((k, i, all) => i === 0 || all[i - 1].cans !== k.cans);
  const image = r.image_path ? storageUrl("product-images", r.image_path) : "";
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    tagline: r.tagline,
    description: r.description,
    tags: r.tags,
    profile: r.profile,
    serve: r.serve,
    syrup: r.syrup,
    image,
    // Without a hero backdrop the can photo stands in.
    heroImage: r.hero_image_path ? storageUrl("product-images", r.hero_image_path) : image,
    colors: { bg: r.color_bg, deep: r.color_deep, soft: r.color_soft },
    can: { x: r.can_x, y: r.can_y, w: r.can_w, h: r.can_h },
    packs,
    price: packs.length ? Math.min(...packs.map((k) => Math.round(k.price / k.cans))) : 0,
    stock: sellable,
  };
}

/** Published products, in shop order. */
export const getProducts = unstable_cache(
  async (): Promise<Product[]> => {
    const db = publicClient();
    const [{ data, error }, packs, stock] = await Promise.all([
      db.from("items").select(PRODUCT_COLUMNS).eq("status", "published").order("sort_order").order("name"),
      db.from("store_packs").select("id, product_id, label, price, store_pack_items(product_id, cans)").eq("is_active", true),
      db.from("store_availability").select("product_id, cans"),
    ]);
    if (error) throw new Error(`Could not load products: ${why(error.message)}`);
    if (packs.error) throw new Error(`Could not load packs: ${why(packs.error.message)}`);
    if (stock.error) throw new Error(`Could not load stock: ${why(stock.error.message)}`);
    const sellable = new Map(stock.data.map((x) => [x.product_id as string, x.cans as number]));
    return (data as ProductRow[]).map((r) => toProduct(r, packs.data as PackRow[], sellable.get(r.id) ?? 0));
  },
  ["products"],
  { tags: [TAGS.catalog] },
);

export async function getProduct(slug: string) {
  return (await getProducts()).find((p) => p.slug === slug);
}

// Where DUNC delivers: every PIN prefix of every warehouse in use
// (Inventory, Warehouses in the admin portal).
export type City = { name: string; state: string; areas: { prefix: string; warehouseId: string }[] };

export const getCities = unstable_cache(
  async (): Promise<City[]> => {
    const { data, error } = await publicClient()
      .from("delivery_areas")
      .select("warehouse_id, city, state, pin_prefix")
      .order("city");
    if (error) throw new Error(`Could not load delivery areas: ${why(error.message)}`);
    const cities = new Map<string, City>();
    for (const c of data) {
      const city: City = cities.get(c.city) ?? { name: c.city, state: c.state, areas: [] };
      city.areas.push({ prefix: c.pin_prefix, warehouseId: c.warehouse_id });
      cities.set(c.city, city);
    }
    return [...cities.values()];
  },
  ["cities"],
  { tags: [TAGS.cities] },
);

/** Approved reviews for one product, newest first. */
export const getReviews = unstable_cache(
  async (productId: string): Promise<Review[]> => {
    const { data, error } = await publicClient()
      .from("reviews")
      .select("id, name, rating, title, body, liked, photos, source, created_at")
      .eq("product_id", productId)
      .eq("status", "approved")
      .order("created_at", { ascending: false });
    if (error) throw new Error(`Could not load reviews: ${why(error.message)}`);
    return data.map((r) => ({
      id: r.id,
      name: r.name,
      date: r.created_at,
      rating: r.rating,
      title: r.title ?? undefined,
      body: r.body,
      liked: r.liked,
      photos: (r.photos as string[]).map((p) => storageUrl("review-photos", p)),
      source: r.source ?? undefined,
    }));
  },
  ["reviews"],
  { tags: [TAGS.reviews] },
);
