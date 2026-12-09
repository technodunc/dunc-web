import "server-only";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Role = "customer" | "admin" | "superadmin";
export type AdminUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: "admin" | "superadmin";
};

/**
 * The prefix for links inside the portal: "/admin" normally, "" when the
 * portal is served on its own subdomain. Set by src/proxy.ts.
 */
export async function adminBase() {
  return (await headers()).get("x-admin-base") ?? "/admin";
}

/** A portal link, e.g. adminHref(base, "/products"). */
export const adminHref = (base: string, path = "/") =>
  `${base}${path === "/" ? "" : path}` || "/";

/**
 * The signed-in admin, or no page at all. Call at the top of every portal
 * page and server action: the role is read from the database each time, so
 * access ends the moment the superadmin revokes it.
 *
 * Signed out -> login page. Signed in but not an admin -> a plain 404, which
 * gives no hint that a portal exists.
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
  if (!userId) redirect(adminHref(await adminBase(), "/login"));

  const { data } = await supabase
    .from("users")
    .select("id, email, first_name, last_name, role")
    .eq("id", userId)
    .maybeSingle();
  if (!data || (data.role !== "admin" && data.role !== "superadmin")) notFound();

  return {
    id: data.id,
    email: data.email,
    firstName: data.first_name,
    lastName: data.last_name,
    role: data.role,
  };
});

/** As requireAdmin, but only the superadmin gets through. */
export async function requireSuperadmin() {
  const admin = await requireAdmin();
  if (admin.role !== "superadmin") notFound();
  return admin;
}
