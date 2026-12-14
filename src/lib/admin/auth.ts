import "server-only";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { type Access, fullAccess, type Level, type ModuleKey, MODULES, moduleForPath, noAccess } from "./access";

export type Role = "customer" | "admin" | "superadmin";
export type AdminUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: "admin" | "superadmin";
  avatarPath: string | null;
  /** The photo of the Google account. Shown until the person uploads their own. */
  googlePhoto: string | null;
  /** View and edit switches per module. The superadmin has them all. */
  access: Access;
};

/**
 * The prefix for links inside the portal: "/admin" normally, "" when the
 * portal is served on its own subdomain. Set by src/proxy.ts.
 */
export async function adminBase() {
  return (await headers()).get("x-admin-base") ?? "/admin";
}

/** A portal link, e.g. adminHref(base, "/items"). */
export const adminHref = (base: string, path = "/") =>
  `${base}${path === "/" ? "" : path}` || "/";

/**
 * The Google profile photo from the session token. Accepted only as an https
 * address on Google's own image host, because it is put into an <img src>.
 */
function googlePhotoOf(meta: unknown): string | null {
  const m = (meta ?? {}) as Record<string, unknown>;
  const raw = typeof m.avatar_url === "string" ? m.avatar_url : typeof m.picture === "string" ? m.picture : "";
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.hostname.endsWith(".googleusercontent.com") ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * The signed-in admin, or no page at all. Call at the top of every portal
 * page, route and server action. The role and the module switches are read
 * from the database each time, so access ends the moment it is taken away.
 *
 * Signed out -> login page. Signed in but not an admin -> a plain 404, which
 * gives no hint that a portal exists. An admin without view access to the
 * module of the page they asked for -> the "no access" notice.
 */
export const requireAdmin = cache(async (): Promise<AdminUser> => {
  const supabase = await createClient();
  // Checks the signature and expiry of the session token on this server (the
  // project signs tokens with ES256), so a forged cookie is rejected without
  // a second network trip. src/proxy.ts has already asked Supabase whether
  // the session is still live. Do NOT replace this with getSession(): that
  // trusts the cookie as it is.
  const { data: verified, error: tokenError } = await supabase.auth.getClaims();
  const userId = tokenError ? undefined : verified?.claims?.sub;
  const base = await adminBase();
  if (!userId) redirect(adminHref(base, "/login"));

  const { data } = await supabase
    .from("users")
    .select(
      "id, email, first_name, last_name, role, avatar_path, user_access!user_access_user_id_fkey(module, can_view, can_edit)",
    )
    .eq("id", userId)
    .maybeSingle();
  if (!data || (data.role !== "admin" && data.role !== "superadmin")) notFound();

  let access: Access;
  if (data.role === "superadmin") {
    access = fullAccess();
  } else {
    access = noAccess();
    for (const row of data.user_access ?? []) {
      if (row.module in access) {
        access[row.module as ModuleKey] = { view: row.can_view, edit: row.can_view && row.can_edit };
      }
    }
  }
  const admin: AdminUser = {
    id: data.id,
    email: data.email,
    firstName: data.first_name,
    lastName: data.last_name,
    role: data.role,
    avatarPath: data.avatar_path,
    googlePhoto: googlePhotoOf(verified?.claims?.user_metadata),
    access,
  };

  // The page being asked for. src/proxy.ts writes this header itself, so a
  // visitor cannot set it. Routes with a file extension skip the proxy and
  // must call requireAccess() themselves.
  const path = (await headers()).get("x-admin-path");
  const wanted = path ? moduleForPath(path) : null;
  // A path that belongs to no module is closed, except to the superadmin.
  if (wanted === undefined && data.role !== "superadmin") redirect(adminHref(base, "/no-access"));
  if (wanted && !access[wanted].view) {
    // The home page sends a user without the dashboard to their first module.
    const first = path === "/" ? MODULES.find((m) => access[m.key].view) : undefined;
    redirect(adminHref(base, first ? first.path : "/no-access"));
  }
  return admin;
});

/** The admin, if they may view (or edit) this module. Otherwise the "no access" notice. */
export async function requireAccess(module: ModuleKey, level: Level = "view") {
  const admin = await requireAdmin();
  if (!admin.access[module][level]) redirect(adminHref(await adminBase(), "/no-access"));
  return admin;
}

/** For server actions that change data in a module. */
export const requireEdit = (module: ModuleKey) => requireAccess(module, "edit");

/** As requireAdmin, but only the superadmin gets through. */
export async function requireSuperadmin() {
  const admin = await requireAdmin();
  if (admin.role !== "superadmin") notFound();
  return admin;
}
