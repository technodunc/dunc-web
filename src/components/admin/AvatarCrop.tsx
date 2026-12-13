"use client";

import { Check, LoaderCircle, X, ZoomIn } from "lucide-react";
import { useMemo, useRef, useState } from "react";

/** Side of the crop window on screen, and of the saved photo, in pixels. */
const VIEW = 240;
const OUT = 512;
const MAX_ZOOM = 4;

type Pos = { x: number; y: number };

/**
 * Crop a picture to a square. The circle shows what the portal displays.
 * Drag the picture to move it, use the slider or the arrow keys to adjust.
 * The result is a 512 x 512 image, so the upload is always small.
 */
export function AvatarCrop({
  file,
  onDone,
  onCancel,
}: {
  file: File;
  onDone: (photo: Blob) => Promise<void>;
  onCancel: () => void;
}) {
  // One address for the chosen file. It is released as soon as the picture has loaded.
  const src = useMemo(() => URL.createObjectURL(file), [file]);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const drag = useRef<{ px: number; py: number; start: Pos } | null>(null);

  // The picture always covers the window: its short side fills it at zoom 1.
  const scale = size ? (VIEW / Math.min(size.w, size.h)) * zoom : 1;
  const shown = size
    ? { w: size.w * scale, h: size.h * scale }
    : { w: VIEW, h: VIEW };
  const clamp = (p: Pos, w = shown.w, h = shown.h): Pos => ({
    x: Math.min(0, Math.max(VIEW - w, p.x)),
    y: Math.min(0, Math.max(VIEW - h, p.y)),
  });

  const changeZoom = (next: number) => {
    if (!size) return;
    const z = Math.min(MAX_ZOOM, Math.max(1, next));
    const ratio = z / zoom;
    // Keep the centre of the window on the same part of the picture.
    const centre = VIEW / 2;
    const s = (VIEW / Math.min(size.w, size.h)) * z;
    setPos(
      clamp(
        {
          x: centre - (centre - pos.x) * ratio,
          y: centre - (centre - pos.y) * ratio,
        },
        size.w * s,
        size.h * s,
      ),
    );
    setZoom(z);
  };

  const save = async () => {
    if (!img.current || !size) return;
    setBusy(true);
    const canvas = document.createElement("canvas");
    canvas.width = OUT;
    canvas.height = OUT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return setBusy(false);
    ctx.imageSmoothingQuality = "high";
    const side = VIEW / scale;
    ctx.drawImage(
      img.current,
      -pos.x / scale,
      -pos.y / scale,
      side,
      side,
      0,
      0,
      OUT,
      OUT,
    );
    const as = (type: string) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
    // Some browsers cannot write WebP and answer with a PNG; ask for a JPG then.
    let blob = await as("image/webp");
    if (blob?.type !== "image/webp") blob = await as("image/jpeg");
    if (blob) await onDone(blob);
    setBusy(false);
  };

  return (
    <div className="flex flex-wrap items-start gap-5">
      <div
        role="application"
        tabIndex={0}
        aria-label="Photo position. Drag, or use the arrow keys, to move the photo."
        className="crop-view relative shrink-0 cursor-grab touch-none overflow-hidden rounded-md bg-raised active:cursor-grabbing"
        style={{ width: VIEW, height: VIEW }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { px: e.clientX, py: e.clientY, start: pos };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d)
            setPos(
              clamp({
                x: d.start.x + e.clientX - d.px,
                y: d.start.y + e.clientY - d.py,
              }),
            );
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 24 : 8;
          const move: Record<string, Pos> = {
            ArrowLeft: { x: step, y: 0 },
            ArrowRight: { x: -step, y: 0 },
            ArrowUp: { x: 0, y: step },
            ArrowDown: { x: 0, y: -step },
          };
          const m = move[e.key];
          if (m) {
            e.preventDefault();
            setPos(clamp({ x: pos.x + m.x, y: pos.y + m.y }));
          }
        }}
      >
        {src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={img}
            src={src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute left-0 top-0 max-w-none select-none"
            style={{
              width: shown.w,
              height: shown.h,
              transform: `translate(${pos.x}px, ${pos.y}px)`,
            }}
            onLoad={(e) => {
              const w = e.currentTarget.naturalWidth;
              const h = e.currentTarget.naturalHeight;
              const s = VIEW / Math.min(w, h);
              URL.revokeObjectURL(src);
              setSize({ w, h });
              setZoom(1);
              // Start in the middle of the picture.
              setPos({ x: (VIEW - w * s) / 2, y: (VIEW - h * s) / 2 });
            }}
          />
        )}
        {/* Everything outside the circle is dimmed: the circle is what people see. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgb(0_0_0/0.55)] ring-1 ring-white/70"
        />
      </div>

      <div className="min-w-48 flex-1">
        <p className="text-sm font-medium">Place your photo</p>
        <p className="mt-0.5 text-[13px] text-muted">
          Drag the photo until your face is inside the circle. The portal shows
          the circle.
        </p>
        <label className="mt-4 flex items-center gap-2 text-[13px] text-muted">
          <ZoomIn size={15} aria-hidden />
          <span className="sr-only">Zoom</span>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => changeZoom(Number(e.target.value))}
            className="w-full max-w-56 accent-[var(--a-fg)]"
          />
        </label>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={save}
            disabled={busy || !size}
          >
            {busy ? (
              <LoaderCircle size={14} className="spin" aria-hidden />
            ) : (
              <Check size={14} aria-hidden />
            )}
            Use this photo
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onCancel}
            disabled={busy}
          >
            <X size={14} aria-hidden />
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
