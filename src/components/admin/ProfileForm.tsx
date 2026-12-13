"use client";

import { Missing, Req, useFormGuard } from "./form-guard";

import { ImageUp, LoaderCircle } from "lucide-react";
import { useActionState, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { saveProfile } from "@/app/admin/access-actions";
import type { FormState } from "@/app/admin/actions";
import { storageUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/client";
import { AvatarCrop } from "./AvatarCrop";
import { FormSection } from "./Steps";

const TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
};
// The picture is cropped and made small before it is sent, so a large source is fine.
const MAX_BYTES = 15 * 1024 * 1024;

export type Profile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  bio: string | null;
  avatar_path: string | null;
};

/** An admin's own photo, name, phone and bio. */
export function ProfileForm({
  profile,
  googlePhoto,
}: {
  profile: Profile;
  googlePhoto: string | null;
}) {
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(profile.avatar_path ?? "");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<File | null>(null);
  const [state, save, saving] = useActionState<FormState, FormData>(
    async (prev, data) => {
      const result = await saveProfile(prev, data);
      if (result?.ok) toast.success("Profile saved.");
      else if (result?.error) toast.error(result.error);
      return result;
    },
    null,
  );
  const { bind, missing, locked } = useFormGuard(save);
  const errors = state?.fields;

  const pick = (f: File | undefined) => {
    if (file.current) file.current.value = "";
    if (!f) return;
    if (!TYPES[f.type]) return toast.error("Use a WebP, PNG or JPG image.");
    if (f.size > MAX_BYTES)
      return toast.error("That image is over 15 MB. Use a smaller one.");
    setPicked(f);
  };

  // The cropped photo goes straight to storage, into this user's own folder.
  // The bucket refuses any other folder, any other file type and anything over 2 MB.
  const upload = async (photo: Blob) => {
    const ext = TYPES[photo.type];
    if (!ext)
      return void toast.error(
        "This browser could not prepare the photo. Try another browser.",
      );
    setBusy(true);
    const path = `${profile.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient()
      .storage.from("avatars")
      .upload(path, photo, {
        contentType: photo.type,
        cacheControl: "31536000",
      });
    setBusy(false);
    if (error)
      return void toast.error(
        "The upload failed. Check your connection and try again.",
      );
    setPhoto(path);
    setPicked(null);
    toast.info("Photo ready. Save your profile to keep it.");
  };

  const field = (name: keyof Profile, label: string, max: number) => (
    <div>
      <label htmlFor={`${id}-${name}`} className="field-label">
        {label}
        {name === "first_name" && <Req />}
      </label>
      <input
        id={`${id}-${name}`}
        name={name}
        required={name === "first_name"}
        className="input"
        defaultValue={(profile[name] as string | null) ?? ""}
        maxLength={max}
        aria-invalid={!!errors?.[name]}
        aria-describedby={errors?.[name] ? `${id}-${name}-e` : undefined}
      />
      {errors?.[name] && (
        <p id={`${id}-${name}-e`} role="alert" className="field-error">
          {errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <form action={save} noValidate {...bind}>
      <input type="hidden" name="avatar_path" value={photo} />
      <FormSection title="Photo">
        {picked ? (
          <AvatarCrop
            file={picked}
            onDone={upload}
            onCancel={() => setPicked(null)}
          />
        ) : (
          <div className="flex items-center gap-4">
            <span className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-raised text-lg font-medium text-muted">
              {photo || googlePhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photo ? storageUrl("avatars", photo) : googlePhoto!}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                (profile.first_name?.[0] ?? "?").toUpperCase()
              )}
            </span>
            <div>
              <input
                ref={file}
                id={`${id}-photo`}
                type="file"
                accept="image/webp,image/png,image/jpeg"
                className="sr-only"
                onChange={(e) => pick(e.target.files?.[0])}
              />
              <div className="flex flex-wrap gap-2">
                <label
                  htmlFor={`${id}-photo`}
                  className="btn btn-sm cursor-pointer"
                >
                  <ImageUp size={14} aria-hidden />
                  {photo ? "Change photo" : "Upload a photo"}
                </label>
                {photo && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setPhoto("")}
                  >
                    {googlePhoto ? "Use my Google photo" : "Remove"}
                  </button>
                )}
              </div>
              <p className="field-hint">
                {photo
                  ? "Your own photo."
                  : googlePhoto
                    ? "This is the photo of your Google account."
                    : "No photo yet."}{" "}
                WebP, PNG or JPG. You crop it to a square in the next step.
              </p>
              {errors?.avatar_path && (
                <p role="alert" className="field-error">
                  {errors.avatar_path}
                </p>
              )}
            </div>
          </div>
        )}
      </FormSection>

      <FormSection title="About you">
        <div className="grid gap-3 sm:grid-cols-3">
          {field("first_name", "First name", 40)}
          {field("last_name", "Last name", 40)}
          {field("phone", "Phone", 20)}
        </div>
        <div className="mt-3">
          <label htmlFor={`${id}-bio`} className="field-label">
            Bio
          </label>
          <textarea
            id={`${id}-bio`}
            name="bio"
            className="input min-h-20 py-2"
            defaultValue={profile.bio ?? ""}
            maxLength={300}
            placeholder="Your role at DUNC, in a line or two"
            aria-invalid={!!errors?.bio}
          />
          {errors?.bio && (
            <p role="alert" className="field-error">
              {errors.bio}
            </p>
          )}
        </div>
      </FormSection>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={saving || busy || !!picked || locked}
          className="btn btn-primary"
        >
          {saving && <LoaderCircle size={15} className="spin" aria-hidden />}
          Save profile
        </button>
        <Missing labels={missing} />
      </div>
    </form>
  );
}
