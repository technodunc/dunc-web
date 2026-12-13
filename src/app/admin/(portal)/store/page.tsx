import { ExternalLink, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { deletePack, savePack } from "@/app/admin/master-actions";
import { ActionButton, ActionForm, type FieldDef } from "@/components/admin/MasterForm";
import { PageHeader, inr } from "@/components/admin/ui";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";
import { cans } from "@/lib/admin/stock";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Product pages" };

const FIELDS: FieldDef[] = [
  { name: "label", required: true, label: "Label", placeholder: "e.g. Pack of 6", span: 4 },
  { name: "cans", required: true, label: "Cans", type: "number", span: 2 },
  { name: "price", required: true, label: "Price (₹, GST included)", type: "number", span: 3 },
  { name: "is_active", label: "On sale", type: "checkbox", span: 3 },
];

type Pack = { id: string; label: string; price: number; is_active: boolean; store_pack_items: { product_id: string; cans: number }[] };

export default async function D2C() {
  await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const [{ data: products, error }, { data: stock }] = await Promise.all([
    supabase
      .from("items")
      .select("id, name, slug, status, color_bg, store_packs!store_packs_product_id_fkey(id, label, price, is_active, store_pack_items(product_id, cans))")
      .order("sort_order")
      .order("name"),
    supabase.from("store_availability").select("product_id, cans"),
  ]);
  const sellable = (id: string) => stock?.find((s) => s.product_id === id)?.cans ?? 0;

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Listings"
        description="What the shop sells for each flavour. A pack shows as sold out when the flavour has fewer sellable cans than the pack holds."
      />
      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Listings could not be loaded: {error.message}
        </p>
      ) : (
        <div className="space-y-6">
          {(products ?? []).map((p) => {
            const packs = (p.store_packs as unknown as Pack[])
              .map((k) => ({ ...k, cans: k.store_pack_items.find((i) => i.product_id === p.id)?.cans ?? 0, mixed: k.store_pack_items.length !== 1 }))
              .sort((a, b) => a.cans - b.cans);
            const have = sellable(p.id);
            return (
              <section key={p.id} className="card">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-3 sm:px-5">
                  <span aria-hidden className="h-2.5 w-2.5 rounded-full border border-line" style={{ background: p.color_bg }} />
                  <h2 className="text-sm font-medium">{p.name}</h2>
                  {p.status === "draft" ? <span className="badge">Draft · hidden</span> : <span className="badge badge-success">Live</span>}
                  <span className="flex-1 text-[13px] text-muted">{cans(have)} cans to sell</span>
                  <Link href={adminHref(base, `/items/${p.id}`)} className="text-[13px] text-muted underline hover:text-fg">
                    Edit page content
                  </Link>
                  {p.status === "published" && (
                    <a href={`/shop/${p.slug}`} target="_blank" rel="noreferrer" className="text-muted hover:text-fg" aria-label={`Open ${p.name} on the shop`}>
                      <ExternalLink size={14} aria-hidden />
                    </a>
                  )}
                </div>
                <ul>
                  {packs.map((k) => (
                    <li key={k.id} className="border-b border-line">
                      <details className="group">
                        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-raised sm:px-5 [&::-webkit-details-marker]:hidden">
                          <span className="text-sm font-medium">{k.label}</span>
                          <span className="min-w-0 flex-1 text-[13px] text-muted">
                            {k.cans} cans · {inr(Math.round(k.price / Math.max(1, k.cans)))} a can
                          </span>
                          {!k.is_active ? (
                            <span className="badge">Off</span>
                          ) : have < k.cans ? (
                            <span className="badge badge-danger">Sold out</span>
                          ) : (
                            <span className="badge badge-success">On sale</span>
                          )}
                          <span className="w-20 text-right font-mono text-sm tabular-nums">{inr(k.price)}</span>
                        </summary>
                        <div className="border-t border-line bg-bg px-4 py-4 sm:px-5">
                          {k.mixed ? (
                            <p className="text-[13px] text-muted">This pack holds more than one flavour. The shop does not sell mixed packs yet.</p>
                          ) : (
                            <ActionForm
                              action={savePack.bind(null, k.id)}
                              fields={FIELDS}
                              values={{ label: k.label, cans: k.cans, price: k.price, is_active: k.is_active }}
                              submit="Save"
                              saved="Pack saved."
                              primary={false}
                              extra={
                                <ActionButton
                                  action={deletePack.bind(null, k.id)}
                                  done="Pack deleted."
                                  confirm={`Delete ${k.label} for ${p.name}? Past orders keep their details.`}
                                  className="btn btn-danger px-2.5!"
                                  title="Delete this pack"
                                >
                                  <Trash2 size={15} aria-hidden />
                                </ActionButton>
                              }
                            >
                              <input type="hidden" name="product_id" value={p.id} />
                            </ActionForm>
                          )}
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
                <details className="group">
                  <summary className="cursor-pointer list-none px-4 py-3 text-[13px] text-muted hover:text-fg sm:px-5 [&::-webkit-details-marker]:hidden">
                    + Add a pack
                  </summary>
                  <div className="border-t border-line bg-bg px-4 py-4 sm:px-5">
                    <ActionForm action={savePack.bind(null, null)} fields={FIELDS} submit="Add pack" saved="Pack added." resetOnSave>
                      <input type="hidden" name="product_id" value={p.id} />
                    </ActionForm>
                  </div>
                </details>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
