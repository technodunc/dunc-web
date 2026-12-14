// Every image is served from Supabase Storage. Buckets:
//   product-images  can photos and hero backdrops (uploaded in the admin portal)
//   site-assets     art used by fixed sections: steps/, moments/, garnish/
//   review-photos   photos visitors attach to reviews
//   avatars         profile photos of portal users
export type Bucket = "product-images" | "site-assets" | "review-photos" | "avatars";

const base = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set.");
  return `${url}/storage/v1/object/public`;
};

/** Public URL of a file in a bucket. */
export const storageUrl = (bucket: Bucket, path: string) =>
  `${base()}/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;

/** Public URL of a fixed site image, e.g. asset("steps/tea.webp"). */
export const asset = (path: string) => storageUrl("site-assets", path);
