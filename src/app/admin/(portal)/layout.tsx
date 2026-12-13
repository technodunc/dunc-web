import { AdminNav } from "@/components/admin/AdminNav";
import { adminBase, requireAdmin } from "@/lib/admin/auth";
import { MODULE_KEYS } from "@/lib/admin/access";
import { storageUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

// Shell for every signed-in portal page. requireAdmin() stops anyone who is
// not an admin before anything renders.
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const base = await adminBase();
  const supabase = await createClient();
  const [{ count }, { count: unread }] = await Promise.all([
    supabase.from("reviews").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);

  return (
    <>
      <AdminNav
        base={base}
        superadmin={admin.role === "superadmin"}
        canView={MODULE_KEYS.filter((k) => admin.access[k].view)}
        pendingReviews={count ?? 0}
        unread={unread ?? 0}
        user={{
          name: [admin.firstName, admin.lastName].filter(Boolean).join(" "),
          email: admin.email,
          avatarUrl: admin.avatarPath ? storageUrl("avatars", admin.avatarPath) : admin.googlePhoto,
        }}
        // On the subdomain the shop is a different site; otherwise it is "/".
        shopUrl={base ? "/" : (process.env.NEXT_PUBLIC_SHOP_URL ?? "https://drinkdunc.com")}
      />
      <div className="md:pl-60">
        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 md:px-8 md:pb-16 md:pt-10">{children}</main>
      </div>
    </>
  );
}
