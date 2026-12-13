import { renderToBuffer } from "@react-pdf/renderer";
import { requireAccess } from "@/lib/admin/auth";
import { InvoiceDocument } from "@/lib/admin/invoice-pdf";
import { type InvoiceSnapshot, invoiceFileName } from "@/lib/admin/sales";
import { createClient } from "@/lib/supabase/server";

// The PDF of one tax invoice or quotation. Admins only; never cached.
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAccess("sales");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.from("invoices").select("number, kind, status, issued_at, snapshot").eq("id", id).maybeSingle();
  if (!data) return new Response("Not found", { status: 404 });
  const snap = data.snapshot as InvoiceSnapshot;
  // ?download=1 saves the file; without it the browser shows the PDF.
  const disposition = new URL(request.url).searchParams.get("download") === "1" ? "attachment" : "inline";
  const pdf = await renderToBuffer(
    <InvoiceDocument number={data.number} kind={data.kind} issuedAt={data.issued_at} cancelled={data.status === "cancelled"} snap={snap} />,
  );
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${invoiceFileName(snap.bill_to?.name ?? "Customer", data.issued_at, data.number)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
