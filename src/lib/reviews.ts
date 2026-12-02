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
  slug: string;
  name: string;
  /** ISO date */
  date: string;
  rating: number;
  title?: string;
  body: string;
  liked: Like[];
  /** Data URLs (visitor uploads) or site paths */
  photos: string[];
  /** Where a carried-over review came from */
  source?: string;
};

// The three reviews published on the previous drinkdunc.com, word for word
// (read 2026-11-20). That site showed them under a 5-star rating and had no
// titles or "liked" tags, so none are added here.
export const SEED_REVIEWS: Review[] = [
  {
    id: "seed-1",
    slug: "spiced-jamun",
    name: "Rishu Anand",
    date: "2026-11-15",
    rating: 5,
    body: "If you enjoy nostalgic Indian flavours reimagined in a modern, probiotic drink, this is an easy must-try. It’s bold, fizzy, and feels genuinely crafted rather than artificial. Will definitely be stocking up on more!",
    liked: [],
    photos: [],
    source: "drinkdunc.com",
  },
  {
    id: "seed-2",
    slug: "passion-fruit",
    name: "Aliviya",
    date: "2026-11-10",
    rating: 5,
    body: "I love the idea of passion fruit kombucha. It was flavourful and fizzy. Love the packaging.",
    liked: [],
    photos: [],
    source: "drinkdunc.com",
  },
  {
    id: "seed-3",
    slug: "spiced-jamun",
    name: "Rishu A",
    date: "2026-11-10",
    rating: 5,
    body: "I loved the Spiced Jamun flavour. It was so refreshing and flavourful. Would like to order more. Highly recommended. Thanks.",
    liked: [],
    photos: [],
    source: "drinkdunc.com",
  },
];

export const REVIEWS_KEY = "dunc-reviews-v1";

// ---------------------------------------------------------------------------
// Where visitor reviews live until there is a backend: this browser's
// localStorage, read through a tiny store so React can subscribe to it.
// Swap `add` and `get` for API calls when the backend exists.
// ---------------------------------------------------------------------------
const EMPTY: Review[] = [];
let cache: Review[] | null = null;
const listeners = new Set<() => void>();

export const reviewStore = {
  subscribe(cb: () => void) {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
  get(): Review[] {
    if (cache === null) {
      try {
        cache = JSON.parse(localStorage.getItem(REVIEWS_KEY) || "[]") as Review[];
      } catch {
        cache = [];
      }
    }
    return cache;
  },
  getServer(): Review[] {
    return EMPTY;
  },
  add(r: Review) {
    cache = [r, ...reviewStore.get()];
    try {
      localStorage.setItem(REVIEWS_KEY, JSON.stringify(cache));
    } catch {
      // Storage full (large photos): the review stays for this visit only.
    }
    listeners.forEach((l) => l());
  },
};
