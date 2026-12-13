import { Check, RotateCcw, Star, Trash2, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { deleteReview, setReviewStatus } from "@/app/admin/actions";
import { Empty, PageHeader, fmtDate } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { storageUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reviews" };

const TABS = [
  { id: "pending", label: "Waiting" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
] as const;
type Status = (typeof TABS)[number]["id"];

const EMPTY: Record<Status, { title: string; body: string }> = {
  pending: { title: "Nothing waiting", body: "When a visitor posts a review it lands here for you to approve or reject." },
  approved: { title: "No approved reviews", body: "Approved reviews are the ones shown on the product pages." },
  rejected: { title: "No rejected reviews", body: "Rejected reviews stay hidden from the shop. You can restore or delete them here." },
};

export default async function Reviews({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const base = await adminBase();
  const wanted = (await searchParams).status;
  const status: Status = TABS.some((t) => t.id === wanted) ? (wanted as Status) : "pending";

  const supabase = await createClient();
  const [{ data }, counts] = await Promise.all([
    supabase
      .from("reviews")
      .select("id, name, rating, title, body, liked, photos, source, created_at, products:items(name, slug)")
      .eq("status", status)
      .order("created_at", { ascending: false })
      .limit(100),
    Promise.all(
      TABS.map((t) =>
        supabase.from("reviews").select("id", { count: "exact", head: true }).eq("status", t.id),
      ),
    ),
  ]);
  const reviews = data ?? [];

  return (
    <>
      <PageHeader title="Reviews" description="A review shows on the shop only after you approve it." />

      <div role="tablist" aria-label="Review status" className="mb-5 flex gap-1 border-b border-line">
        {TABS.map((t, i) => {
          const active = t.id === status;
          return (
            <Link
              key={t.id}
              role="tab"
              aria-selected={active}
              href={adminHref(base, t.id === "pending" ? "/store/reviews" : `/store/reviews?status=${t.id}`)}
              className={`-mb-px flex h-10 items-center gap-2 border-b-2 px-3 text-sm transition-colors ${
                active ? "border-fg font-medium text-fg" : "border-transparent text-muted hover:text-fg"
              }`}
            >
              {t.label}
              <span className="font-mono text-xs text-faint">{counts[i].count ?? 0}</span>
            </Link>
          );
        })}
      </div>

      {reviews.length === 0 ? (
        <Empty {...EMPTY[status]} />
      ) : (
        <ul className="space-y-3">
          {reviews.map((r) => {
            const product = r.products as unknown as { name: string; slug: string } | null;
            const photos = (r.photos as string[]) ?? [];
            return (
              <li key={r.id} className="card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {r.name}
                      <span className="font-normal text-muted"> on {product?.name ?? "a deleted product"}</span>
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${r.rating} out of 5 stars`}>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            size={13}
                            aria-hidden
                            className={n <= r.rating ? "fill-warn text-warn" : "text-line-strong"}
                          />
                        ))}
                      </span>
                      <span>{fmtDate(r.created_at)}</span>
                      {r.source && <span className="badge">from {r.source}</span>}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {status !== "approved" && (
                      <form action={setReviewStatus.bind(null, r.id, "approved")}>
                        <button className="btn btn-sm btn-primary">
                          <Check size={14} aria-hidden />
                          Approve
                        </button>
                      </form>
                    )}
                    {status !== "rejected" && (
                      <form action={setReviewStatus.bind(null, r.id, "rejected")}>
                        <button className="btn btn-sm">
                          <X size={14} aria-hidden />
                          {status === "approved" ? "Unpublish" : "Reject"}
                        </button>
                      </form>
                    )}
                    {status === "rejected" && (
                      <>
                        <form action={setReviewStatus.bind(null, r.id, "pending")}>
                          <button className="btn btn-sm">
                            <RotateCcw size={14} aria-hidden />
                            Move to waiting
                          </button>
                        </form>
                        <form action={deleteReview.bind(null, r.id)}>
                          <button className="btn btn-sm btn-danger" aria-label={`Delete the review by ${r.name} for good`}>
                            <Trash2 size={14} aria-hidden />
                            Delete
                          </button>
                        </form>
                      </>
                    )}
                  </div>
                </div>

                {r.title && <p className="mt-3 font-medium">{r.title}</p>}
                <p className="mt-2 max-w-[70ch] whitespace-pre-line text-sm leading-relaxed">{r.body}</p>

                {((r.liked as string[]) ?? []).length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(r.liked as string[]).map((l) => (
                      <span key={l} className="badge">
                        {l}
                      </span>
                    ))}
                  </div>
                )}
                {photos.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {photos.map((p) => (
                      <a
                        key={p}
                        href={storageUrl("review-photos", p)}
                        target="_blank"
                        rel="noreferrer"
                        className="block h-20 w-20 overflow-hidden rounded-md border border-line"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={storageUrl("review-photos", p)} alt={`Photo from ${r.name}`} className="h-full w-full object-cover" loading="lazy" />
                      </a>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
