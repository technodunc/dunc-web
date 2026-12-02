"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Product } from "@/lib/products";
import { submitReview } from "@/lib/review-actions";
import {
  LIKES,
  MAX_PHOTOS,
  reviewSchema,
  type Like,
  type Review,
} from "@/lib/reviews";
import { createClient } from "@/lib/supabase/client";

const STAR = "M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.6l-5.900 3.100 1.200-6.600L2.500 9.500l6.600-.900z";

function Stars({ value, size = 18 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 24 24" width={size} height={size} aria-hidden>
          <path d={STAR} className={n <= Math.round(value) ? "fill-gold" : "fill-ink/15"} />
        </svg>
      ))}
    </span>
  );
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Shrink a photo in the browser before it is uploaded. */
async function toJpeg(file: File, max = 1200): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas");
  cv.width = Math.round(bmp.width * k);
  cv.height = Math.round(bmp.height * k);
  cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
  return new Promise((resolve, reject) =>
    cv.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.82),
  );
}

type Errors = Partial<Record<"name" | "rating" | "title" | "body" | "liked" | "photos", string>>;

/**
 * Reviews for one flavour: a rating summary, what people liked most, the
 * reviews themselves, and a form to add one. The form is checked with zod
 * (src/lib/reviews.ts), then saved as "pending": it appears here once an
 * admin approves it. `reviews` are the approved ones, read on the server.
 */
export function Reviews({ p, reviews }: { p: Product; reviews: Review[] }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(4);
  const [sent, setSent] = useState(false);

  // form state
  const [name, setName] = useState("");
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [liked, setLiked] = useState<Like[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const formTop = useRef<HTMLFormElement>(null);

  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const list = reviews;

  const count = list.length;
  const avg = count ? list.reduce((n, r) => n + r.rating, 0) / count : 0;
  const spread = [5, 4, 3, 2, 1].map((s) => ({
    stars: s,
    n: list.filter((r) => r.rating === s).length,
  }));
  const likedCounts = LIKES.map((l) => ({
    like: l,
    n: list.filter((r) => r.liked.includes(l)).length,
  }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);

  const toggleLike = (l: Like) =>
    setLiked((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]));

  const addFiles = (picked: FileList | null) => {
    if (!picked) return;
    setFiles((cur) => [...cur, ...Array.from(picked)].slice(0, MAX_PHOTOS + 1));
    if (fileInput.current) fileInput.current.value = "";
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = reviewSchema.safeParse({
      name,
      rating,
      title,
      body,
      liked,
      photos: files.map((f) => ({ name: f.name, type: f.type, size: f.size })),
    });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Errors;
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      formTop.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      // Photos go straight to storage; the review row then points at them.
      const supabase = createClient();
      const photoPaths: string[] = [];
      for (const f of files) {
        const path = `submitted/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage
          .from("review-photos")
          .upload(path, await toJpeg(f), { contentType: "image/jpeg" });
        if (error) throw new Error("upload");
        photoPaths.push(path);
      }
      const res = await submitReview({
        slug: p.slug,
        name: parsed.data.name,
        rating: parsed.data.rating,
        title: parsed.data.title,
        body: parsed.data.body,
        liked: parsed.data.liked,
        photoPaths,
      });
      if (!res.ok) {
        setErrors({ body: res.error });
        return;
      }
      setName("");
      setRating(0);
      setTitle("");
      setBody("");
      setLiked([]);
      setFiles([]);
      setOpen(false);
      setSent(true);
    } catch {
      setErrors({ photos: "One of the photos could not be uploaded. Remove it and try again." });
    } finally {
      setBusy(false);
    }
  };

  const field =
    "w-full rounded-2xl border border-ink/20 bg-paper px-4 py-3 text-base outline-none transition-colors placeholder:text-stone focus:border-ink aria-[invalid=true]:border-red-600";
  const err = (k: keyof Errors) =>
    errors[k] ? (
      <p id={`rev-${k}-err`} className="mt-1.5 text-sm font-semibold text-red-700">
        {errors[k]}
      </p>
    ) : null;

  return (
    <section id="reviews" className="bg-paper px-4 py-24 md:px-6 md:py-32">
      <div className="mx-auto grid max-w-6xl gap-12 md:grid-cols-[0.8fr_1.6fr] md:gap-16">
        {/* Summary */}
        <div className="md:sticky md:top-28 md:self-start">
          <h2 className="display text-[15vw] md:text-[6.5vw]">Reviews</h2>
          {count > 0 ? (
            <>
              <div className="mt-4 flex items-end gap-4">
                <span className="display text-8xl leading-none tabular-nums">{avg.toFixed(1)}</span>
                <span className="pb-2">
                  <Stars value={avg} size={22} />
                  <span className="mt-1 block text-sm text-stone">
                    {count} review{count === 1 ? "" : "s"} of {p.name}
                  </span>
                </span>
              </div>
              <ul className="mt-6 space-y-1.5">
                {spread.map((s) => (
                  <li key={s.stars} className="flex items-center gap-3 text-sm tabular-nums">
                    <span className="w-8 shrink-0 font-semibold">{s.stars} ★</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink/10">
                      <span
                        className="block h-full rounded-full bg-gold transition-[width] duration-700"
                        style={{ width: `${(s.n / count) * 100}%` }}
                      />
                    </span>
                    <span className="w-5 shrink-0 text-right text-stone">{s.n}</span>
                  </li>
                ))}
              </ul>
              {likedCounts.length > 0 && (
                <div className="mt-6">
                  <p className="mb-2 text-sm font-semibold">Liked most</p>
                  <div className="flex flex-wrap gap-2">
                    {likedCounts.map((x) => (
                      <span key={x.like} className="rounded-full bg-ink/8 px-3 py-1.5 text-sm font-semibold">
                        {x.like} <span className="text-stone">· {x.n}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="mt-4 max-w-xs text-lg text-stone">
              No reviews of {p.name} yet. Tried it? Be the first to say how it went.
            </p>
          )}
          <button
            onClick={() => {
              setOpen((v) => !v);
              setSent(false);
            }}
            aria-expanded={open}
            className="mt-8 rounded-full bg-ink px-7 py-4 font-bold text-cream transition hover:bg-gold hover:text-ink"
          >
            {open ? "Close the form" : "Write a review"}
          </button>
        </div>

        {/* Form + list */}
        <div className="min-w-0">
          {sent && (
            <p role="status" className="mb-6 rounded-2xl bg-ink px-5 py-4 font-semibold text-cream">
              Thank you. Your review will appear here once we have checked it.
            </p>
          )}

          {open && (
            <form
              ref={formTop}
              onSubmit={submit}
              noValidate
              className="dunc-tabpanel mb-10 rounded-[1.75rem] border border-ink/15 bg-cream p-5 md:p-7"
            >
              <h3 className="display text-4xl">Your review of {p.name}</h3>

              <fieldset className="mt-6">
                <legend className="mb-2 text-sm font-semibold">Your rating</legend>
                <div
                  role="radiogroup"
                  aria-label="Rating out of 5"
                  aria-invalid={!!errors.rating}
                  tabIndex={-1}
                  className="flex gap-1 outline-none"
                  onMouseLeave={() => setHover(0)}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={rating === n}
                      aria-label={`${n} star${n === 1 ? "" : "s"}`}
                      onMouseEnter={() => setHover(n)}
                      onFocus={() => setHover(n)}
                      onBlur={() => setHover(0)}
                      onClick={() => setRating(n)}
                      className="rounded-full p-1 transition-transform duration-200 hover:scale-125 focus-visible:outline-2 focus-visible:outline-ink"
                    >
                      <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden>
                        <path
                          d={STAR}
                          className={`transition-colors duration-150 ${n <= (hover || rating) ? "fill-gold" : "fill-ink/15"}`}
                        />
                      </svg>
                    </button>
                  ))}
                </div>
                {err("rating")}
              </fieldset>

              <div className="mt-5 grid gap-5 md:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold">Your name</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? "rev-name-err" : undefined}
                    className={field}
                  />
                  {err("name")}
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold">Title</span>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Sum it up in a line"
                    aria-invalid={!!errors.title}
                    aria-describedby={errors.title ? "rev-title-err" : undefined}
                    className={field}
                  />
                  {err("title")}
                </label>
              </div>

              <label className="mt-5 block">
                <span className="mb-2 flex justify-between text-sm font-semibold">
                  Your review
                  <span className="font-normal tabular-nums text-stone">{body.trim().length}/1000</span>
                </span>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={4}
                  placeholder="How did it taste? When did you drink it?"
                  aria-invalid={!!errors.body}
                  aria-describedby={errors.body ? "rev-body-err" : undefined}
                  className={`${field} resize-y`}
                />
                {err("body")}
              </label>

              <fieldset className="mt-5">
                <legend className="mb-2 text-sm font-semibold">
                  What did you like? <span className="font-normal text-stone">Pick up to 4</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {LIKES.map((l) => {
                    const on = liked.includes(l);
                    return (
                      <button
                        key={l}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleLike(l)}
                        className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors duration-200 ${on ? "border-ink bg-ink text-cream" : "border-ink/20 hover:border-ink"}`}
                      >
                        {l}
                      </button>
                    );
                  })}
                </div>
                {err("liked")}
              </fieldset>

              <fieldset className="mt-5">
                <legend className="mb-2 text-sm font-semibold">
                  Photos <span className="font-normal text-stone">Optional, up to {MAX_PHOTOS}</span>
                </legend>
                <div className="flex flex-wrap gap-3">
                  {previews.map((src, i) => (
                    <div key={src} className="relative h-24 w-24 overflow-hidden rounded-2xl">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        aria-label={`Remove photo ${i + 1}`}
                        onClick={() => setFiles((cur) => cur.filter((_, k) => k !== i))}
                        className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-ink/80 text-sm text-cream"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  {files.length < MAX_PHOTOS && (
                    <button
                      type="button"
                      onClick={() => fileInput.current?.click()}
                      className="grid h-24 w-24 place-items-center rounded-2xl border-2 border-dashed border-ink/25 text-sm font-semibold transition-colors hover:border-ink"
                    >
                      + Add
                    </button>
                  )}
                </div>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  hidden
                  onChange={(e) => addFiles(e.target.files)}
                />
                {err("photos")}
              </fieldset>

              <div className="mt-7 flex flex-wrap items-center gap-4">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-full bg-ink px-8 py-4 font-bold text-cream transition hover:bg-gold hover:text-ink disabled:opacity-60"
                >
                  {busy ? "Posting…" : "Post review"}
                </button>
                <p className="text-xs text-stone">
                  Reviews are checked before they appear.
                </p>
              </div>
            </form>
          )}

          {list.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2">
              {list.slice(0, shown).map((r) => (
                <li key={r.id} className="flex flex-col rounded-[1.75rem] border border-ink/12 bg-cream p-6">
                  <Stars value={r.rating} />
                  {r.title && <p className="mt-3 text-lg font-bold">{r.title}</p>}
                  <p className="mt-2 leading-relaxed text-ink/85">{r.body}</p>
                  {r.photos.length > 0 && (
                    <div className="mt-4 flex gap-2">
                      {r.photos.map((src, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={i}
                          src={src}
                          alt={`Photo from ${r.name}`}
                          loading="lazy"
                          className="h-20 w-20 rounded-xl object-cover"
                        />
                      ))}
                    </div>
                  )}
                  {r.liked.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {r.liked.map((l) => (
                        <span key={l} className="rounded-full bg-ink/8 px-2.5 py-1 text-xs font-semibold">
                          {l}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="mt-auto flex items-center gap-3 pt-5 text-sm">
                    <span
                      className="grid h-9 w-9 place-items-center rounded-full font-bold"
                      style={{ background: p.colors.bg, color: p.colors.deep }}
                      aria-hidden
                    >
                      {r.name.charAt(0).toUpperCase()}
                    </span>
                    <span>
                      <span className="block font-bold">{r.name}</span>
                      <span className="text-stone">{fmtDate(r.date)}</span>
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          )}
          {list.length > shown && (
            <button
              onClick={() => setShown((n) => n + 4)}
              className="mt-6 rounded-full border-2 border-ink px-6 py-3 font-bold transition hover:bg-ink hover:text-cream"
            >
              Show more reviews
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
