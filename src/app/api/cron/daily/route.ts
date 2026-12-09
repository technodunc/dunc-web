import { timingSafeEqual } from "node:crypto";
import { emailPendingAlerts } from "@/lib/admin/alert-email";
import { site } from "@/lib/site";
import { createAdminClient } from "@/lib/supabase/admin";

// The daily job. Vercel Cron calls it with "Authorization: Bearer <CRON_SECRET>".
// It runs the stock checks (which write notifications) and, when Brevo is set
// up, emails the alerts that have not been emailed yet.
export const dynamic = "force-dynamic";

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  // No secret set means the job is off: never run it for an anonymous caller.
  if (!secret || !same(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const supabase = createAdminClient();
  if (!supabase) return Response.json({ error: "not_configured" }, { status: 503 });

  const { data: created, error } = await supabase.rpc("run_daily_checks");
  if (error) {
    console.error("daily checks failed:", error.message);
    return Response.json({ error: "checks_failed" }, { status: 500 });
  }

  const emailed = await emailPendingAlerts(supabase, site.url);
  return Response.json({ ok: true, created: created ?? 0, emailed });
}
