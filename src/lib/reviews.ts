import { z } from "zod";

/** The "what did you like" choices. */
export const LIKES = [
  "Taste",
  "Fizz",
  "Not too sweet",
  "Dry finish",
  "Flavour",
  "Packaging",
  "Freshness",
] as const;
export type Like = (typeof LIKES)[number];

export const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** What a visitor must send to post a review. Messages are shown as written. */
export const reviewSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Tell us your name (at least 2 letters).")
    .max(40, "Keep your name under 40 characters."),
  rating: z
    .number()
    .int()
    .min(1, "Pick a star rating.")
    .max(5, "Ratings go up to 5."),
  title: z
    .string()
    .trim()
    .min(3, "Give your review a short title.")
    .max(80, "Keep the title under 80 characters."),
  body: z
    .string()
    .trim()
    .min(20, "Write at least 20 characters about the drink.")
    .max(1000, "Keep it under 1,000 characters."),
  liked: z.array(z.enum(LIKES)).max(4, "Pick up to 4."),
  photos: z
    .array(
      z.object({
        name: z.string(),
        type: z
          .string()
          .regex(/^image\/(jpeg|png|webp)$/, "Photos must be JPG, PNG or WebP."),
        size: z.number().max(MAX_PHOTO_BYTES, "Each photo must be under 5 MB."),
      }),
    )
    .max(MAX_PHOTOS, `Add up to ${MAX_PHOTOS} photos.`),
});
export type ReviewInput = z.infer<typeof reviewSchema>;

export type Review = {
  id: string;
  name: string;
  /** ISO date */
  date: string;
  rating: number;
  title?: string;
  body: string;
  liked: Like[];
  /** Full URLs of photos in the review-photos storage bucket */
  photos: string[];
  /** Where a carried-over review came from */
  source?: string;
};
