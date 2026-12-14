import { markdownFor } from "@/lib/markdown";

// Markdown twin of every page. Reached by `Accept: text/markdown` on the page
// URL, or by adding `.md` to it (see rewrites in next.config.ts).
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ path?: string[] }> },
) {
  const { path } = await ctx.params;
  const md = await markdownFor((path ?? []).join("/"));
  if (!md) return new Response("Not found\n", { status: 404 });
  return new Response(md, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Vary: "Accept",
      "X-Robots-Tag": "noindex",
    },
  });
}
