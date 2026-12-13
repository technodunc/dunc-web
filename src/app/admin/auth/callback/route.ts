import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Google sends the visitor back here after sign-in. The one-time code is
// swapped for a session, then the account's role decides what happens next:
// admins go to the portal; everyone else is signed out again and sees a 404.
export async function GET(request: NextRequest) {
  const base = request.headers.get("x-admin-base") ?? "/admin";
  const url = request.nextUrl;
  // Behind Vercel the public host arrives in x-forwarded-host.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const origin = `${url.protocol}//${host}`;
  const to = (path: string) => NextResponse.redirect(new URL(`${base}${path}` || "/", origin));

  const code = url.searchParams.get("code");
  if (!code) return to("/login");

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return to("/login");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("users").select("role").eq("id", user.id).maybeSingle()
    : { data: null };

  if (profile?.role !== "admin" && profile?.role !== "superadmin") {
    await supabase.auth.signOut();
    return new NextResponse("Not found\n", { status: 404 });
  }
  // Shown as "Last login" in Settings. A failure here must not block sign-in.
  await supabase.rpc("touch_login").then(() => null, () => null);
  return to("");
}
