import { renderToBuffer } from "@react-pdf/renderer";
import { requireAdmin } from "@/lib/admin/auth";
import { InvoiceDocument } from "@/lib/admin/invoice-pdf";
import { type InvoiceSnapshot, invoiceFileName } from "@/lib/admin/sales";
import { createClient } from "@/lib/supabase/server";

// The PDF of one tax invoice or quotation. Admins only; never cached.
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.from("invoices").select("number, kind, status, issued_at, snapshot").eq("id", id).maybeSingle();
  if (!data) return new Response("Not found", { status: 404 });
  const snap = data.snapshot as InvoiceSnapshot;
  const pdf = await renderToBuffer(
    <InvoiceDocument number={data.number} kind={data.kind} issuedAt={data.issued_at} cancelled={data.status === "cancelled"} snap={snap} />,
  );
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoiceFileName(snap.bill_to?.name ?? "Customer", data.issued_at, data.number)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
