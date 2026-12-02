import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Signs the admin out. POST only, so a link or image on another site cannot
// trigger it.
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const base = request.headers.get("x-admin-base") ?? "/admin";
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const origin = `${request.nextUrl.protocol}//${host}`;
  return NextResponse.redirect(new URL(`${base}/login`, origin), { status: 303 });
}
