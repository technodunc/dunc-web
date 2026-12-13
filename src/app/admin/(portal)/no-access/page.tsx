import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { MODULES } from "@/lib/admin/access";
import { adminBase, adminHref, requireAdmin } from "@/lib/admin/auth";

export const metadata = { title: "No access" };

// Shown when an admin opens a module, or sends a change, that their access
// does not cover. Access is read on every request, so this also appears the
// moment the superadmin takes a module away.
export default async function NoAccessPage() {
  const [admin, base] = await Promise.all([requireAdmin(), adminBase()]);
  const open = MODULES.filter((m) => admin.access[m.key].view);

  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-raised text-muted">
        <LockKeyhole size={20} aria-hidden />
      </span>
      <h1 className="mt-5 text-xl font-semibold tracking-tight">You do not have access to this</h1>
      <p className="mt-2 text-sm text-muted">
        Your access does not include this screen or this action. If your access was changed a moment ago, sign out
        and sign in again. To get access, ask the superadmin.
      </p>
      <form action={`${base}/auth/signout`} method="post" className="mt-6">
        <button type="submit" className="btn btn-primary">
          Sign out
        </button>
      </form>
      {open.length > 0 && (
        <div className="mt-8 border-t border-line pt-6">
          <p className="text-[13px] text-muted">You can open</p>
          <ul className="mt-3 flex flex-wrap justify-center gap-2">
            {open.map((m) => (
              <li key={m.key}>
                <Link href={adminHref(base, m.path)} className="btn btn-sm">
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
