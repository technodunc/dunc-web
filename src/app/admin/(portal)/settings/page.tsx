import type { Metadata } from "next";
import { sendTestEmail } from "@/app/admin/email-actions";
import { emailReady } from "@/lib/admin/alert-email";
import { saveSettings } from "@/app/admin/master-actions";
import { ActionButton, ActionForm, type FieldDef } from "@/components/admin/MasterForm";
import { ThemeSetting } from "@/components/admin/ThemeToggle";
import { PageHeader } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

const COMPANY: FieldDef[] = [
  { name: "legal_name", section: "Registration", sectionHint: "As printed at the top of every invoice.", label: "Legal name", span: 6, hint: "As registered for GST." },
  { name: "gstin", section: "Registration", label: "GSTIN", span: 3, mono: true },
  { name: "fssai", section: "Registration", label: "FSSAI number", span: 3, mono: true },
  { name: "address", section: "Address and contact", label: "Address", type: "textarea", span: 12 },
  { name: "state", section: "Address and contact", label: "State", span: 3 },
  { name: "state_code", section: "Address and contact", label: "GST state code", span: 3, mono: true, hint: "29 for Karnataka." },
  { name: "phone", section: "Address and contact", label: "Phone", span: 3 },
  { name: "email", section: "Address and contact", label: "Email", span: 3 },
  { name: "bank_account_name", section: "Bank account", sectionHint: "Printed on invoices, for customers who pay by bank transfer.", label: "Bank account name", span: 6 },
  { name: "bank_account_no", section: "Bank account", label: "Account number", span: 6, mono: true },
  { name: "bank_ifsc", section: "Bank account", label: "IFSC", span: 3, mono: true },
  { name: "bank_name", section: "Bank account", label: "Bank", span: 3 },
  { name: "bank_branch", section: "Bank account", label: "Branch address", span: 6 },
  { name: "terms", section: "Invoice terms", label: "Terms printed on invoices", type: "textarea", span: 12, hint: "One term per line." },
];
const THRESHOLDS: FieldDef[] = [
  { name: "stock_age_days", label: "Alert after days in the warehouse", type: "number", span: 6, hint: "Counted from the day the purchase order was completed." },
  { name: "min_sale_days", label: "Sampling only under days to expiry", type: "number", span: 6, hint: "Stock closer to expiry than this is not sold; it goes to sampling." },
  { name: "recall_months", label: "B2B recall alert after months", type: "number", span: 6, hint: "Counted from the manufacturing date." },
  { name: "low_cans", label: "Low stock level (cans per flavour)", type: "number", span: 6 },
];
const ALERTS: FieldDef[] = [
  { name: "emails", label: "Send alert emails to", span: 12, placeholder: "name@example.com, other@example.com", hint: "One email lists the new alerts, after each daily check and after Check now. Alerts always show in the portal." },
];

export default async function Settings() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").select("key, value");
  const get = (key: string) => (data?.find((r) => r.key === key)?.value ?? {}) as Record<string, string | number>;
  const alerts = get("alerts") as unknown as { emails?: string[] };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" description="Company details printed on invoices, and when the portal raises an alert." />
      <ThemeSetting />
      {error ? (
        <p role="alert" className="card border-danger px-4 py-3 text-sm text-danger">
          Settings could not be loaded: {error.message}
        </p>
      ) : (
        <div className="space-y-6">
          <section className="card p-4 sm:p-5">
            <h2 className="text-sm font-medium">Company</h2>
            <p className="mb-4 mt-0.5 text-[13px] text-muted">Shown at the top and bottom of every tax invoice and quotation.</p>
            <ActionForm action={saveSettings.bind(null, "company")} fields={COMPANY} values={get("company")} submit="Save company" saved="Company details saved." steps="edit" />
          </section>
          <section className="card p-4 sm:p-5">
            <h2 className="text-sm font-medium">Stock rules</h2>
            <p className="mb-4 mt-0.5 text-[13px] text-muted">Used by first-expiry-first-out and by the daily checks.</p>
            <ActionForm action={saveSettings.bind(null, "thresholds")} fields={THRESHOLDS} values={get("thresholds")} submit="Save rules" saved="Stock rules saved." />
          </section>
          <section className="card p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 className="text-sm font-medium">Alert emails</h2>
              <span className={emailReady() ? "badge badge-success" : "badge badge-warn"}>{emailReady() ? "Email service connected" : "Email service not connected"}</span>
              <span className="flex-1" />
              <ActionButton action={sendTestEmail} done="Test email sent. Check the inbox." className="btn btn-sm">
                Send test email
              </ActionButton>
            </div>
            <ActionForm action={saveSettings.bind(null, "alerts")} fields={ALERTS} values={{ emails: (alerts.emails ?? []).join(", ") }} submit="Save emails" saved="Alert emails saved." />
          </section>
        </div>
      )}
    </div>
  );
}
