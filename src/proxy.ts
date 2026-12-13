import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Runs before every page request. Two jobs:
//
// 1. Host routing for the admin portal. The portal's pages live under
//    /admin. On the admin host (ADMIN_HOST, e.g. admin.drinkdunc.com) the
//    prefix is hidden: /products is served from /admin/products. Once
//    ADMIN_HOST is set, /admin on any other host is a 404, so the portal
//    exists only on its own subdomain. With ADMIN_HOST unset (local work,
//    Vercel previews) the portal is reachable at /admin.
//
// 2. For portal requests only: keep the Supabase session fresh and send
//    signed-out visitors to the login page. Whether the signed-in user is
//    actually an admin is checked on the server by every page and action
//    (src/lib/admin/auth.ts); this file only handles "signed in or not".

const PUBLIC = ["/admin/login", "/admin/auth/callback"];

export async function proxy(request: NextRequest) {
  const url = request.nextUrl;
  const host = (request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const adminHost = process.env.ADMIN_HOST?.toLowerCase();
  const onAdminHost =
    host === adminHost ||
    // Lets the subdomain behaviour be tried locally at admin.localhost:3000.
    (process.env.NODE_ENV === "development" && host === "admin.localhost");
  const underAdmin = url.pathname === "/admin" || url.pathname.startsWith("/admin/");

  let path: string; // the real /admin/... path this request maps to
  if (onAdminHost) {
    if (underAdmin) {
      // Keep URLs clean on the subdomain: /admin/products -> /products.
      const clean = url.clone();
      clean.pathname = url.pathname.slice("/admin".length) || "/";
      return NextResponse.redirect(clean);
    }
    path = url.pathname === "/" ? "/admin" : `/admin${url.pathname}`;
  } else if (underAdmin) {
    if (adminHost) return new NextResponse("Not found\n", { status: 404 });
    path = url.pathname;
  } else {
    return NextResponse.next(); // storefront: nothing to do
  }

  // The prefix links inside the portal should use: "" on the subdomain.
  const base = onAdminHost ? "" : "/admin";
  const headers = new Headers(request.headers);
  headers.set("x-admin-base", base);
  // The portal path being asked for, without the prefix: "/", "/items/abc".
  // Set here (never taken from the request) so the access check can trust it.
  headers.set("x-admin-path", path.slice("/admin".length) || "/");

  const respond = () => {
    if (!onAdminHost) return NextResponse.next({ request: { headers } });
    const target = url.clone();
    target.pathname = path;
    return NextResponse.rewrite(target, { request: { headers } });
  };
  let response = respond();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return response;

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, cacheHeaders) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = respond();
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [k, v] of Object.entries(cacheHeaders ?? {})) response.headers.set(k, v);
      },
    },
  });

  // Checks the session with Supabase and refreshes it when it is close to
  // expiring. Must run before any decision below.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublic = PUBLIC.includes(path);
  if (!user && !isPublic) {
    const login = url.clone();
    login.pathname = `${base}/login`;
    login.search = "";
    return NextResponse.redirect(login);
  }
  if (user && path === "/admin/login") {
    const home = url.clone();
    home.pathname = base || "/";
    home.search = "";
    return NextResponse.redirect(home);
  }
  return response;
}

export const config = {
  // Pages only: skip Next's own files, API routes and anything with a file
  // extension (images, icons, llms.txt).
  matcher: ["/((?!_next/|api/|.*\\.[\\w]+$).*)"],
};
