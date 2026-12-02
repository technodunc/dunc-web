// One-off: copy the site's images from public/ into Supabase Storage.
//
//   node --env-file=.env.local scripts/upload-images.mjs
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY. Safe to re-run:
// files are overwritten with the same content.
//
//   public/products/**  -> bucket product-images, under products/
//   public/steps/**     -> bucket site-assets, under steps/
//   public/moments/**   -> bucket site-assets, under moments/
//   public/garnish/**   -> bucket site-assets, under garnish/
//   public/brand/**     -> bucket site-assets, under brand/ (the logo)
import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.");
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false } });

const TYPES = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml" };
const JOBS = [
  { dir: "products", bucket: "product-images" },
  { dir: "steps", bucket: "site-assets" },
  { dir: "moments", bucket: "site-assets" },
  { dir: "garnish", bucket: "site-assets" },
  { dir: "brand", bucket: "site-assets" },
];

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

let done = 0;
let failed = 0;
for (const { dir, bucket } of JOBS) {
  for await (const file of walk(join("public", dir))) {
    const contentType = TYPES[extname(file).toLowerCase()];
    if (!contentType) continue; // e.g. CREDITS.md
    const path = relative("public", file).split("\\").join("/");
    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, await readFile(file), { contentType, upsert: true, cacheControl: "31536000" });
    if (error) {
      failed++;
      console.error(`FAILED ${bucket}/${path}: ${error.message}`);
    } else {
      done++;
      console.log(`ok     ${bucket}/${path}`);
    }
  }
}
console.log(`\n${done} uploaded, ${failed} failed.`);
process.exit(failed ? 1 : 0);
