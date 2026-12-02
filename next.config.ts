import type { NextConfig } from "next";

// Any request that asks for markdown gets the markdown twin of the page.
const wantsMarkdown = [
  { type: "header" as const, key: "accept", value: "(.*)text/markdown(.*)" },
];

// Every image is served from Supabase Storage (see src/lib/storage.ts).
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : undefined;

const nextConfig: NextConfig = {
  images: {
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return {
      beforeFiles: [
        // Content negotiation: same URL, markdown when the client asks for it.
        { source: "/", has: wantsMarkdown, destination: "/md" },
        {
          source: "/:path((?!md|_next|api|admin|products|llms\\.txt).+)",
          has: wantsMarkdown,
          destination: "/md/:path",
        },
        // Explicit .md URLs.
        { source: "/index.md", destination: "/md" },
        { source: "/:path(.+)\\.md", destination: "/md/:path" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      // Product pages moved from /flavours/<name> to /shop/<name>. The old
      // URLs are the ones the previous site used, so keep them working.
      { source: "/flavours/:slug", destination: "/shop/:slug", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/((?!_next|products).*)",
        headers: [{ key: "Vary", value: "Accept" }],
      },
    ];
  },
};

export default nextConfig;
