"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useProducts } from "./CatalogProvider";
import type { Product } from "@/lib/products";

const R = 0.265; // can radius
const BODY_RATIO = 2.58; // label height / can diameter, measured from the photos
const BODY_H = BODY_RATIO * 2 * R;
const BODY_Y = 0.07; // where the printed body starts above the base
const TEX_W = 768;
const DRAG_SPEED = 0.011; // radians per pixel dragged

type Api = { setProduct: (p: Product) => void };

/** Lets a parent blend two flavours' labels: t = 0 shows `a`, 1 shows `b`. Bump `kick` for a spin. */
export type CanMix = { a: string; b: string; t: number; kick: number };

/**
 * A real-time 3D can (three.js) that you can grab and spin.
 *
 * There is no flat label artwork yet, so the label is taken from the product
 * photo: the can's front in the photo is projected back onto a cylinder, once
 * for the front half and once for the back. Lid, shoulder and base are
 * modelled metal. Swap `buildLabel` for a plain texture load when the
 * print-ready label files exist.
 *
 * Changing `p` swaps the label on the same can with a quick spin, so one can
 * can stand in for every flavour (the hero does this).
 *
 * Falls back to the photo when WebGL is unavailable (unless `fallback` is off).
 */
export function Can3D({
  p,
  spin = 0.45,
  start = -0.35,
  fallback = true,
  scrollSpin = false,
  mix,
}: {
  p: Product;
  spin?: number;
  start?: number;
  fallback?: boolean;
  /** Turn the can as the page scrolls, on top of its slow spin. */
  scrollSpin?: boolean;
  /** When given, the parent drives the label each frame (see CanMix). */
  mix?: React.RefObject<CanMix | null>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const current = useRef(p);
  // Every flavour, so a travelling can can preload all the labels.
  const products = useProducts();
  const all = useRef(products);
  useEffect(() => {
    all.current = products;
  }, [products]);
  const [ready, setReady] = useState(false);
  const [grabbing, setGrabbing] = useState(false);

  // Flavour change: swap the label on the live can.
  useEffect(() => {
    if (current.current.slug === p.slug) return;
    current.current = p;
    api.current?.setProduct(p);
  }, [p]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let dead = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      const { RoomEnvironment } = await import(
        "three/examples/jsm/environments/RoomEnvironment.js"
      );
      if (dead) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        return; // keep the photo
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      // Neutral keeps the label's colours; filmic curves wash them out.
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 1;
      renderer.domElement.style.cssText =
        "position:absolute;inset:0;width:100%;height:100%;display:block";

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      const key = new THREE.DirectionalLight(0xffffff, 1.6);
      key.position.set(2.5, 3, 4);
      scene.add(key);

      const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
      camera.position.set(0, 0.05, 4.3);

      // ---- Label texture, built from the photo ----
      const labels = new Map<string, HTMLCanvasElement>();
      const loadCanvas = async (prod: Product) => {
        const hit = labels.get(prod.slug);
        if (hit) return hit;
        const img = new window.Image();
        // The photo comes from Supabase Storage; without this the canvas
        // is tainted and cannot be used as a WebGL texture.
        img.crossOrigin = "anonymous";
        img.src = prod.image;
        await img.decode();
        const cv = buildLabel(img, prod.can);
        labels.set(prod.slug, cv);
        return cv;
      };
      // One canvas feeds the texture. Labels are drawn into it, or one is
      // faded over another, so a flavour change is a dissolve and not a cut.
      const out = document.createElement("canvas");
      let outCtx!: CanvasRenderingContext2D;
      let label!: import("three").CanvasTexture;
      let shown!: HTMLCanvasElement;
      const paint = (a: HTMLCanvasElement, b?: HTMLCanvasElement, t = 0) => {
        outCtx.globalAlpha = 1;
        outCtx.drawImage(a, 0, 0);
        if (b && t > 0) {
          outCtx.globalAlpha = Math.min(1, t);
          outCtx.drawImage(b, 0, 0);
          outCtx.globalAlpha = 1;
        }
        label.needsUpdate = true;
      };
      try {
        shown = await loadCanvas(current.current);
        out.width = shown.width;
        out.height = shown.height;
        outCtx = out.getContext("2d")!;
        label = new THREE.CanvasTexture(out);
        label.colorSpace = THREE.SRGBColorSpace;
        label.anisotropy = renderer.capabilities.getMaxAnisotropy();
        paint(shown);
        if (mix) await Promise.all(all.current.map(loadCanvas));
      } catch {
        renderer.dispose();
        return;
      }
      if (dead) {
        label?.dispose();
        renderer.dispose();
        return;
      }

      // ---- Geometry ----
      const can = new THREE.Group();
      const metal = new THREE.MeshStandardMaterial({
        color: 0xd9dadc,
        metalness: 1,
        roughness: 0.28,
      });
      const top = BODY_Y + BODY_H;
      const profile = [
        [0, 0.03], [0.17, 0.03], [0.2, 0], [0.235, 0.005], [R - 0.003, BODY_Y],
        [R - 0.003, top], [0.245, top + 0.038], [0.228, top + 0.063],
        [0.233, top + 0.075], [0.226, top + 0.081], [0.214, top + 0.075],
        [0.212, top + 0.058], [0, top + 0.055],
      ].map(([x, y]) => new THREE.Vector2(x, y));
      can.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 72), metal));

      const print = new THREE.MeshStandardMaterial({
        // The photo already carries studio lighting, so most of the label's
        // brightness is emitted as-is and only a little comes from the scene.
        map: label,
        color: 0x808080,
        emissive: 0xffffff,
        emissiveMap: label,
        emissiveIntensity: 0.5,
        metalness: 0.2,
        roughness: 0.35,
        side: THREE.DoubleSide,
      });
      can.add(new THREE.Mesh(halfCylinder(THREE, true, BODY_Y, top), print));
      can.add(new THREE.Mesh(halfCylinder(THREE, false, BODY_Y, top), print));

      can.position.y = -(top + 0.08) / 2;
      const rig = new THREE.Group();
      rig.add(can);
      rig.rotation.z = -0.09;
      scene.add(rig);

      // ---- Sizing ----
      const resize = () => {
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // Keep the whole can in frame in narrow containers.
        camera.position.z = Math.max(4.3, 1.5 / camera.aspect);
        camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(el);
      el.appendChild(renderer.domElement);
      resize();

      // ---- Motion: slow spin, grab to spin by hand, tilt toward the pointer ----
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      let angle = start;
      let vel = 0; // extra spin from a drag or a flavour change, decays
      let dragging = false;
      let lastX = 0;
      let lastT = 0;
      const pointer = { x: 0, y: 0 };

      const onDown = (e: PointerEvent) => {
        dragging = true;
        lastX = e.clientX;
        lastT = performance.now();
        vel = 0;
        el.setPointerCapture(e.pointerId);
        setGrabbing(true);
      };
      const onDrag = (e: PointerEvent) => {
        if (!dragging) return;
        const now = performance.now();
        const dx = e.clientX - lastX;
        angle += dx * DRAG_SPEED;
        const dt = Math.max(8, now - lastT) / 1000;
        vel = vel * 0.6 + ((dx * DRAG_SPEED) / dt) * 0.4;
        lastX = e.clientX;
        lastT = now;
      };
      const onUp = (e: PointerEvent) => {
        if (!dragging) return;
        dragging = false;
        if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
        setGrabbing(false);
      };
      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
        pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      };
      el.addEventListener("pointerdown", onDown);
      el.addEventListener("pointermove", onDrag);
      el.addEventListener("pointerup", onUp);
      el.addEventListener("pointercancel", onUp);
      window.addEventListener("pointermove", onMove, { passive: true });

      let visible = true;
      const io = new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
      });
      io.observe(el);

      let raf = 0;
      let last = performance.now();
      let lastScroll = window.scrollY;
      let fade: { from: HTMLCanvasElement; to: HTMLCanvasElement; t0: number } | null = null;
      let mixKey = "";
      let lastKick = mix?.current?.kick ?? 0;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const sy = window.scrollY;
        if (scrollSpin && !dragging && !reduced) angle += (sy - lastScroll) * 0.0045;
        lastScroll = sy;
        if (!visible) return;

        // Label: driven by the parent's mix, or a timed dissolve on our own.
        const m = mix?.current;
        if (m) {
          const key = `${m.a}|${m.b}|${Math.round(m.t * 60)}`;
          const A = labels.get(m.a);
          if (key !== mixKey && A) {
            paint(A, labels.get(m.b), m.t);
            mixKey = key;
          }
          if (m.kick !== lastKick) {
            lastKick = m.kick;
            if (!reduced) vel += 6;
          }
        } else if (fade) {
          const k = Math.min(1, (now - fade.t0) / 650);
          paint(fade.from, fade.to, k * k * (3 - 2 * k));
          if (k >= 1) {
            shown = fade.to;
            fade = null;
          }
        }

        if (!dragging) {
          angle += ((reduced ? 0 : spin) + vel) * dt;
          vel *= Math.pow(0.08, dt); // ease the extra spin out
        }
        can.rotation.y = angle;
        const px = Math.max(-1.5, Math.min(1.5, pointer.x));
        const py = Math.max(-1.5, Math.min(1.5, pointer.y));
        rig.rotation.x += (py * 0.1 - rig.rotation.x) * 0.06;
        rig.rotation.y += (px * 0.18 - rig.rotation.y) * 0.06;
        rig.position.y = reduced ? 0 : Math.sin(now / 1100) * 0.025;
        renderer.render(scene, camera);
      };
      raf = requestAnimationFrame(frame);
      setReady(true);

      api.current = {
        setProduct: async (prod) => {
          try {
            const next = await loadCanvas(prod);
            if (dead || current.current.slug !== prod.slug || mix) return;
            if (reduced) {
              paint(next);
              shown = next;
              return;
            }
            fade = { from: shown, to: next, t0: performance.now() };
            vel += 6; // a turn sells the change
          } catch {}
        },
      };

      cleanup = () => {
        api.current = null;
        cancelAnimationFrame(raf);
        io.disconnect();
        ro.disconnect();
        el.removeEventListener("pointerdown", onDown);
        el.removeEventListener("pointermove", onDrag);
        el.removeEventListener("pointerup", onUp);
        el.removeEventListener("pointercancel", onUp);
        window.removeEventListener("pointermove", onMove);
        renderer.domElement.remove();
        print.map?.dispose();
        pmrem.dispose();
        renderer.dispose();
      };
      if (dead) cleanup();
    })();

    return () => {
      dead = true;
      cleanup();
    };
    // Built once per mount; flavour changes go through api.setProduct.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={host}
      role="img"
      aria-label={`DUNC ${p.name} kombucha can. Drag to spin it.`}
      title="Drag to spin"
      className={`relative h-full w-full touch-pan-y select-none ${ready ? (grabbing ? "cursor-grabbing" : "cursor-grab") : ""}`}
    >
      {/* Soft contact shadow */}
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-[3%] left-1/2 h-[5%] w-[55%] -translate-x-1/2 rounded-[50%] bg-black/35 blur-xl"
      />
      {/* Photo: shown until the 3D can is ready, and kept if WebGL fails */}
      {fallback && (
        <div
          className={`pointer-events-none absolute inset-y-0 left-1/2 aspect-[800/1418] -translate-x-1/2 overflow-hidden rounded-[2rem] transition-opacity duration-500 ${ready ? "invisible opacity-0" : "opacity-100"}`}
        >
          <Image
            src={p.image}
            alt=""
            fill
            sizes="(min-width: 768px) 45vh, 40vw"
            className="object-cover"
          />
        </div>
      )}
    </div>
  );
}

/** Crop the can's front out of the photo and make it wrap cleanly. */
function buildLabel(
  img: HTMLImageElement,
  c: { x: number; y: number; w: number; h: number },
) {
  const cv = document.createElement("canvas");
  cv.width = TEX_W;
  cv.height = Math.round(TEX_W * BODY_RATIO);
  const ctx = cv.getContext("2d")!;
  const imgH = Math.round((c.h / c.w) * TEX_W);
  ctx.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, TEX_W, imgH);

  // The photo's foreground hides the can's foot: paint it in the label's
  // own colour, sampled from the last clean rows, with a short blend.
  const foot = ctx.getImageData(Math.round(TEX_W * 0.25), imgH - 10, Math.round(TEX_W * 0.5), 6).data;
  let fr = 0, fg = 0, fb = 0;
  for (let i = 0; i < foot.length; i += 4) { fr += foot[i]; fg += foot[i + 1]; fb += foot[i + 2]; }
  const fn = foot.length / 4;
  const footColor = `${Math.round(fr / fn)},${Math.round(fg / fn)},${Math.round(fb / fn)}`;
  const blend = ctx.createLinearGradient(0, imgH - 28, 0, imgH);
  blend.addColorStop(0, `rgba(${footColor},0)`);
  blend.addColorStop(1, `rgba(${footColor},1)`);
  ctx.fillStyle = blend;
  ctx.fillRect(0, imgH - 28, TEX_W, 28);
  ctx.fillStyle = `rgb(${footColor})`;
  ctx.fillRect(0, imgH - 1, TEX_W, cv.height - imgH + 1);

  // Both halves of the can meet at the photo's left and right edges. Fade
  // each edge to one shared colour so the two seams disappear.
  const avg = (x: number) => {
    const d = ctx.getImageData(x, Math.round(cv.height * 0.3), 6, Math.round(cv.height * 0.4)).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4;
    return [r / n, g / n, b / n];
  };
  const a = avg(Math.round(TEX_W * 0.04));
  const b = avg(Math.round(TEX_W * 0.94));
  const mix = a.map((v, i) => Math.round((v + b[i]) / 2));
  const edge = TEX_W * 0.11;
  for (const [x0, x1] of [[0, edge], [TEX_W, TEX_W - edge]]) {
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, `rgba(${mix},1)`);
    g.addColorStop(0.35, `rgba(${mix},0.85)`);
    g.addColorStop(1, `rgba(${mix},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(x0, x1), 0, edge, cv.height);
  }
  return cv;
}

/**
 * Half of the can's wall. UVs project the photo straight on (u follows
 * sin of the angle), which undoes the foreshortening a camera adds when it
 * photographs a cylinder.
 */
function halfCylinder(
  THREE: typeof import("three"),
  front: boolean,
  y0: number,
  y1: number,
) {
  const segs = 48;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = (front ? -Math.PI / 2 : Math.PI / 2) + (Math.PI * i) / segs;
    const s = Math.sin(t);
    const c = Math.cos(t);
    const u = front ? (s + 1) / 2 : (1 - s) / 2;
    pos.push(R * s, y0, R * c, R * s, y1, R * c);
    nor.push(s, 0, c, s, 0, c);
    uv.push(u, 0, u, 1);
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 2, a + 3, a, a + 3, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
