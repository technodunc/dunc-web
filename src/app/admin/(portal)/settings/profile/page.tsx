import type { Metadata } from "next";
import { ProfileForm, type Profile } from "@/components/admin/ProfileForm";
import { ThemeSetting } from "@/components/admin/ThemeToggle";
import { PageHeader, fmtDate, fmtDateTime } from "@/components/admin/ui";
import { MODULES } from "@/lib/admin/access";
import { requireAdmin } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My profile" };

// Open to every admin: it shows and changes only the signed-in person's own row.
export default async function ProfilePage() {
  const admin = await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase
    .from("users")
    .select("id, first_name, last_name, phone, bio, avatar_path, created_at, last_login_at")
    .eq("id", admin.id)
    .maybeSingle();
  const profile: Profile = {
    id: admin.id,
    first_name: data?.first_name ?? admin.firstName,
    last_name: data?.last_name ?? admin.lastName,
    phone: data?.phone ?? null,
    bio: data?.bio ?? null,
    avatar_path: data?.avatar_path ?? admin.avatarPath,
  };
  const facts = [
    ["Email", admin.email],
    ["Role", admin.role === "superadmin" ? "Superadmin" : "Admin"],
    ["Date added", data?.created_at ? fmtDate(data.created_at) : "–"],
    ["Last login", data?.last_login_at ? fmtDateTime(data.last_login_at) : "Not recorded yet"],
  ];

  return (
    <div className="max-w-3xl">
      <PageHeader title="My profile" description="Your photo and name are shown to the other people who use this portal." />
      <ThemeSetting />

      <section className="card p-4 sm:p-5">
        <ProfileForm profile={profile} googlePhoto={admin.googlePhoto} />
      </section>

      <dl className="card mt-6 grid grid-cols-2 gap-x-6 gap-y-4 p-4 sm:grid-cols-4 sm:p-5">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 break-words text-sm">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="card mt-6">
        <h2 className="border-b border-line px-4 py-3 text-sm font-medium sm:px-5">Your access</h2>
        <ul>
          {MODULES.map((m) => {
            const a = admin.access[m.key];
            return (
              <li key={m.key} className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-sm last:border-0 sm:px-5">
                <span className="min-w-0 flex-1 truncate">{m.label}</span>
                <span className={a.edit ? "badge badge-success" : a.view ? "badge" : "badge badge-danger"}>
                  {a.edit ? "View and edit" : a.view ? "View only" : "No access"}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="border-t border-line px-4 py-3 text-xs text-muted sm:px-5">Only the superadmin can change this.</p>
      </section>
    </div>
  );
}
