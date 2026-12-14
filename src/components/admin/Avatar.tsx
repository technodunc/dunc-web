import { storageUrl } from "@/lib/storage";

/** Only an https address on Google's own image host may go into an <img src>. */
function safeGooglePhoto(raw: string | null | undefined): string | null {
  try {
    const url = new URL(raw ?? "");
    return url.protocol === "https:" && url.hostname.endsWith(".googleusercontent.com") ? url.href : null;
  } catch {
    return null;
  }
}

/** The address of a person's photo: the one they uploaded, else their Google photo. */
export function photoUrl(avatarPath: string | null | undefined, googlePhoto: string | null | undefined) {
  return avatarPath ? storageUrl("avatars", avatarPath) : safeGooglePhoto(googlePhoto);
}

/** A person's photo in a circle. Without a photo, the first letter of the name. */
export function Avatar({ src, name, size = 32 }: { src: string | null; name: string; size?: number }) {
  const box = { width: size, height: size };
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} style={box} referrerPolicy="no-referrer" loading="lazy" className="shrink-0 rounded-full object-cover" />
  ) : (
    <span aria-hidden style={{ ...box, fontSize: Math.round(size * 0.42) }} className="flex shrink-0 items-center justify-center rounded-full bg-raised font-semibold text-muted">
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}
