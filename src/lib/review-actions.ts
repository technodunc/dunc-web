"use server";

import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getProduct } from "./catalog";
import { MAX_PHOTOS, reviewSchema } from "./reviews";
import { supabaseEnv } from "./supabase/env";

// What the browser sends: the review fields, plus where it stored the photos
// (it uploads them to the review-photos bucket first).
const inputSchema = reviewSchema.omit({ photos: true }).extend({
  slug: z.string().max(80),
  photoPaths: z
    .array(z.string().regex(/^submitted\/[0-9a-f-]{36}\.jpg$/))
    .max(MAX_PHOTOS),
});

export type SubmitReviewResult = { ok: true } | { ok: false; error: string };

/**
 * Save a visitor's review as "pending". It shows on the site only after an
 * admin approves it. Runs without a session: the database policy lets anyone
 * insert a pending review and nothing else.
 */
export async function submitReview(input: unknown): Promise<SubmitReviewResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }
  const { slug, photoPaths, ...review } = parsed.data;

  const product = await getProduct(slug);
  if (!product) return { ok: false, error: "That flavour is no longer listed." };

  const { url, key } = supabaseEnv();
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.from("reviews").insert({
    product_id: product.id,
    name: review.name,
    rating: review.rating,
    title: review.title,
    body: review.body,
    liked: review.liked,
    photos: photoPaths,
    status: "pending",
  });
  if (error) {
    console.error("submitReview failed:", error.message);
    return { ok: false, error: "We could not save your review. Try again in a moment." };
  }
  return { ok: true };
}
