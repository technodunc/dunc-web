"use server";

import type { FormState } from "@/app/admin/actions";
import { requireEdit } from "@/lib/admin/auth";
import { alertRecipients, emailReady, sendEmail } from "@/lib/admin/alert-email";
import { createClient } from "@/lib/supabase/server";

/** Sends a short test message to the alert addresses, to prove Brevo is connected. */
export async function sendTestEmail(): Promise<FormState> {
  await requireEdit("settings");
  if (!emailReady()) return { error: "The email service is not connected. Set BREVO_API_KEY and ALERT_FROM_EMAIL on the server, then restart it." };
  const to = await alertRecipients(await createClient());
  if (to.length === 0) return { error: "Save at least one address under Alert emails first." };
  const sent = await sendEmail(to, "DUNC: test email", "<p>This is a test from the DUNC admin portal. Alert emails are working.</p>");
  if (sent.ok) return { ok: true };
  if (sent.status === 401) return { error: "Brevo did not accept the API key. Check BREVO_API_KEY." };
  if (sent.status === 400) return { error: "Brevo refused the message. Check that the sender address in ALERT_FROM_EMAIL is verified in Brevo." };
  return { error: sent.status ? `Brevo answered with status ${sent.status}. Try again.` : "Brevo could not be reached. Try again." };
}
