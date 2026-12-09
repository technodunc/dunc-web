// Public Supabase settings. Both are safe in the browser: row-level security
// on each table decides what this key can read or write.
//
// The Vercel Supabase integration may set the older ANON_KEY name, so accept
// either. The publishable key wins when both are present.
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      "Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }
  // Catch a wrong value here, with a message that says what to fix, instead
  // of a bare "fetch failed" later.
  let host = "";
  try {
    const parsed = new URL(url);
    host = parsed.protocol === "https:" ? parsed.host : "";
  } catch {}
  if (!host) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL is not a valid https address. It should look like https://<project-ref>.supabase.co, with no quotes or spaces.",
    );
  }
  return { url, key, host };
}
