import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

// Opens one stored file. Files live in private buckets, so this checks the
// caller's access first and then hands out a link that works for one minute.
//   /docs/open/<document id>            an uploaded document
//   /docs/open/<expense id>?src=receipt the receipt of an expense
//   add &dl=1 to download instead of opening
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAccess("docs");
  const { id } = await params;
  const url = new URL(request.url);
  const receipt = url.searchParams.get("src") === "receipt";
  const download = url.searchParams.get("dl") === "1";
  const notFound = () => new NextResponse("Not found", { status: 404 });
  if (!/^[0-9a-f-]{36}$/.test(id)) return notFound();
  // Receipts belong to Expenses.
  if (receipt && !admin.access.expenses.view) return notFound();

  const supabase = await createClient();
  let bucket: string, path: string, name: string;
  if (receipt) {
    const { data } = await supabase.from("expenses").select("name, receipt_path").eq("id", id).maybeSingle();
    if (!data?.receipt_path) return notFound();
    bucket = "receipts";
    path = data.receipt_path;
    name = `Receipt ${data.name}`;
  } else {
    const { data } = await supabase.from("documents").select("name, path").eq("id", id).maybeSingle();
    if (!data) return notFound();
    bucket = "documents";
    path = data.path;
    name = data.name;
  }
  const ext = path.slice(path.lastIndexOf("."));
  const fileName = `${name.replace(/[^\w .-]+/g, "_").slice(0, 80)}${ext}`;
  const { data: signed, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60, download ? { download: fileName } : undefined);
  if (error || !signed?.signedUrl) return notFound();
  return NextResponse.redirect(signed.signedUrl, { status: 303, headers: { "Cache-Control": "no-store" } });
}
