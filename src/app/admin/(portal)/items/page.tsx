import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { storageUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Items" };

export default async function Products() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data, error }, { data: stock }] = await Promise.all([
    supabase.from("items").select("id, slug, sku, name, tagline, image_path, color_bg, status, sleeve:sleeves(code)").order("sort_order").order("name"),
    supabase.from("store_availability").select("product_id, cans"),
  ]);
  const products = (data ?? []).map((p) => ({
    ...p,
    sleeve: (p.sleeve as unknown as { code: string } | null)?.code ?? null,
    cans: stock?.find((s) => s.product_id === p.id)?.cans ?? 0,
  }));

  const stockBadge = (p: (typeof products)[number]) =>
    p.cans === 0 ? (
      <span className="badge badge-danger">Out of stock</span>
    ) : (
      <span className="font-mono text-[13px] tabular-nums">{p.cans.toLocaleString("en-IN")}</span>
    );
  const statusBadge = (status: string) =>
    status === "published" ? <span className="badge badge-success">Published</span> : <span className="badge">Draft</span>;
  const thumb = (p: (typeof products)[number]) => (
    <span
      className="relative block h-11 w-9 shrink-0 overflow-hidden rounded-md border border-line"
      style={{ background: p.color_bg }}
    >
      {p.image_path && (
        <Image src={storageUrl("product-images", p.image_path)} alt="" fill sizes="36px" className="object-cover" />
      )}
    </span>
  );

  return (
    <>
      <PageHeader title="Items" description="Everything DUNC stocks and sells. What you add or change here is what the shop shows.">
        <Link href={adminHref(base, "/items/new")} className="btn btn-primary">
          <Plus size={16} aria-hidden />
          New item
        </Link>
      </PageHeader>

      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Items could not be loaded: {error.message}
        </p>
      ) : products.length === 0 ? (
        <Empty
          title="No items yet"
          body="Add your first item with a photo and its item ID. It appears on the shop once you publish it."
          steps={["Select New item and give the name, item ID, price and photo.", "Publish the item to show it on the shop.", "Add its packs under Online Store, Listings."]}
          action={{ href: adminHref(base, "/items/new"), label: "New item" }}
        />
      ) : (
        <>
          {/* Table from md up */}
          <div className="card hidden overflow-hidden md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-raised text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Item</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Item ID</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Sleeve</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Cans to sell</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id} className="relative border-b border-line transition-colors last:border-0 hover:bg-raised">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {thumb(p)}
                        <div className="min-w-0">
                          <Link
                            href={adminHref(base, `/items/${p.id}`)}
                            className="font-medium after:absolute after:inset-0 after:content-['']"
                          >
                            {p.name}
                          </Link>
                          <p className="truncate font-mono text-xs text-muted">/shop/{p.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">{statusBadge(p.status)}</td>
                    <td className="px-4 py-3 font-mono text-[13px]">{p.sku}</td>
                    <td className="px-4 py-3 font-mono text-[13px]">{p.sleeve ?? <span className="font-sans text-muted">Not linked</span>}</td>
                    <td className="px-4 py-3 text-right">{stockBadge(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Cards on phones */}
          <ul className="space-y-3 md:hidden">
            {products.map((p) => (
              <li key={p.id} className="card relative flex items-center gap-3 p-3">
                {thumb(p)}
                <div className="min-w-0 flex-1">
                  <Link
                    href={adminHref(base, `/items/${p.id}`)}
                    className="block truncate font-medium after:absolute after:inset-0 after:content-['']"
                  >
                    {p.name}
                  </Link>
                  <p className="mt-0.5 font-mono text-xs text-muted">
                    {p.sku}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  {statusBadge(p.status)}
                  {p.cans === 0 ? stockBadge(p) : <span className="text-xs text-muted">{p.cans.toLocaleString("en-IN")} cans</span>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
