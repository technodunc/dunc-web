import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

// Alert emails through Brevo (https://api.brevo.com/v3/smtp/email).
// Off until both variables are set on the server:
//   BREVO_API_KEY     the key from Brevo. Never give it a NEXT_PUBLIC_ name.
//   ALERT_FROM_EMAIL  a sender address that is verified in Brevo.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const emailReady = () => Boolean(process.env.BREVO_API_KEY && process.env.ALERT_FROM_EMAIL);

/** Sends one email. Returns the HTTP status so the caller can say what went wrong. */
export async function sendEmail(to: string[], subject: string, html: string): Promise<{ ok: boolean; status: number }> {
  const key = process.env.BREVO_API_KEY;
  const sender = process.env.ALERT_FROM_EMAIL;
  if (!key || !sender || to.length === 0) return { ok: false, status: 0 };
  try {
    const sent = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { name: "DUNC Admin", email: sender }, to: to.map((email) => ({ email })), subject, htmlContent: html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!sent.ok) console.error("Brevo refused the email with status", sent.status);
    return { ok: sent.ok, status: sent.status };
  } catch (error) {
    console.error("Brevo could not be reached:", error instanceof Error ? error.name : "error");
    return { ok: false, status: 0 };
  }
}

export async function alertRecipients(supabase: SupabaseClient) {
  const { data } = await supabase.from("app_settings").select("value").eq("key", "alerts").maybeSingle();
  return ((data?.value as { emails?: string[] } | null)?.emails ?? []).filter(Boolean);
}

/** Emails every alert that has not been emailed yet, as one message. Returns how many went out. */
export async function emailPendingAlerts(supabase: SupabaseClient, siteUrl: string) {
  if (!emailReady()) return 0;
  const to = await alertRecipients(supabase);
  if (to.length === 0) return 0;
  const { data: pending } = await supabase.from("notifications").select("id, title, body").is("emailed_at", null).order("created_at").limit(100);
  if (!pending?.length) return 0;
  const items = pending.map((n) => `<li><strong>${esc(n.title)}</strong>${n.body ? `<br>${esc(n.body)}` : ""}</li>`).join("");
  const base = siteUrl.replace(/\/$/, "");
  const sent = await sendEmail(
    to,
    `DUNC: ${pending.length} ${pending.length === 1 ? "alert needs" : "alerts need"} attention`,
    `<p>These need attention in the admin portal:</p><ul>${items}</ul><p><a href="${esc(base)}/admin/notifications">Open notifications</a></p>`,
  );
  if (!sent.ok) return 0;
  await supabase.from("notifications").update({ emailed_at: new Date().toISOString() }).in("id", pending.map((n) => n.id));
  return pending.length;
}
