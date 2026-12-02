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

export const PRODUCT_COLUMNS =
  "id, slug, name, tagline, description, tags, profile, serve, syrup, image_path, hero_image_path, color_bg, color_deep, color_soft, can_x, can_y, can_w, can_h, price_per_can, stock_qty, low_stock_at, status, sort_order";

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
  price_per_can: number;
  stock_qty: number;
  low_stock_at: number;
  status: "draft" | "published";
  sort_order: number;
};

/** Database row -> the shape the storefront components use. */
export function toProduct(r: ProductRow): Product {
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
    price: r.price_per_can,
    stock: r.stock_qty,
  };
}

/** Published products, in shop order. */
export const getProducts = unstable_cache(
  async (): Promise<Product[]> => {
    const { data, error } = await publicClient()
      .from("products")
      .select(PRODUCT_COLUMNS)
      .eq("status", "published")
      .order("sort_order")
      .order("name");
    if (error) throw new Error(`Could not load products: ${error.message}`);
    return (data as ProductRow[]).map(toProduct);
  },
  ["products"],
  { tags: [TAGS.catalog] },
);

export async function getProduct(slug: string) {
  return (await getProducts()).find((p) => p.slug === slug);
}

// Where DUNC delivers. No admin screen: this list will come from the
// warehouses once that module exists.
export type City = { name: string; state: string; pinPrefix: string };

export const getCities = unstable_cache(
  async (): Promise<City[]> => {
    const { data, error } = await publicClient()
      .from("delivery_cities")
      .select("name, state, pin_prefix")
      .order("sort_order");
    if (error) throw new Error(`Could not load delivery cities: ${error.message}`);
    return data.map((c) => ({ name: c.name, state: c.state, pinPrefix: c.pin_prefix }));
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
    if (error) throw new Error(`Could not load reviews: ${error.message}`);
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
