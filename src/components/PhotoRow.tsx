"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ProjectImage } from "@/data/projects";

/* ------------------------------------------------------------------
   The photo viewer for one project, rebuilt from the "Photo row"
   section of the "7 portfolio sections" reference:

     - A horizontal row of tall portrait cards you scroll sideways (wheel,
       drag, swipe, arrow keys) with momentum. Each photo is wider than
       its card and lags behind the card's own movement, so the row has
       parallax depth; cards also ease back and dim slightly as they move
       away from centre.
     - Click a card and it grows to fill the screen while every other
       card shrinks into a thumbnail strip along the bottom; the caption
       rises in over it. Click it again (or "All photos") and everything
       flies back into the row.

   Every card's rect is driven from one rAF loop that eases the current
   rect toward the target each frame, so scrolling, expanding and
   collapsing can interrupt each other at any point without jumps. Rects
   are written as px width/height (not a scale), so photos stay sharp at
   full screen.
   ------------------------------------------------------------------ */

type Props = {
  open: boolean;
  onClose: () => void;
  address: string;
  images: ProjectImage[];
};

type Rect = { x: number; y: number; w: number; h: number; iw: number; ih: number; ix: number; iy: number; dim: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function rowLayout(W: number, H: number, n: number) {
  const mobile = W < 768;
  const ch = mobile ? Math.min(H * 0.58, W * 1.15) : Math.min(H * 0.64, 640);
  const cw = ch * (mobile ? 0.72 : 0.68);
  const gap = mobile ? 12 : Math.max(14, W * 0.012);
  const pad = mobile ? 20 : W * 0.06;
  const total = n * cw + (n - 1) * gap;
  const maxScroll = Math.max(0, total - (W - pad * 2));
  // A short row sits centred instead of hugging the left edge.
  const startX = total < W - pad * 2 ? (W - total) / 2 : pad;
  return { mobile, ch, cw, gap, pad, maxScroll, startX };
}

export default function PhotoRowDialog({ open, onClose, address, images }: Props) {
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      return;
    }
    setClosing(true);
    const t = setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 280);
    return () => clearTimeout(t);
  }, [open]);

  if (!mounted || images.length === 0) return null;

  return createPortal(
    <Viewer address={address} images={images} closing={closing} onClose={onClose} />,
    document.body
  );
}

function Viewer({
  address,
  images,
  closing,
  onClose,
}: {
  address: string;
  images: ProjectImage[];
  closing: boolean;
  onClose: () => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [current, setCurrent] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const imgRefs = useRef<(HTMLDivElement | null)[]>([]);
  const shadeRefs = useRef<(HTMLDivElement | null)[]>([]);
  const expandedRef = useRef<number | null>(null);
  const modeChangedAt = useRef(-1e9);
  const scrollTarget = useRef(0);
  const draggedRef = useRef(false);
  // Each photo's real pixel size, read once it loads. The optimizer never
  // upscales, so for the full-screen request this is the uploaded size.
  const natural = useRef<({ w: number; h: number } | null)[]>([]);
  // Some uploads have a white mat baked into the file; it's trimmed off.
  const [crops, setCrops] = useState<Record<number, Crop>>({});
  const n = images.length;

  useEffect(() => {
    expandedRef.current = expanded;
    modeChangedAt.current = performance.now();
  }, [expanded]);

  // Focus, scroll lock, and restoring focus to whatever opened us.
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    rootRef.current?.focus();
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
      prevFocus?.focus?.();
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let W = root.clientWidth;
    let H = root.clientHeight;
    let scrollS = 0;
    let velocity = 0;
    let raf = 0;
    let last = performance.now();
    const opened = last;
    const rects: (Rect | null)[] = images.map(() => null);
    let lastReported = -1;

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastT = 0;
    let pointerId = -1;

    const targets = (L: ReturnType<typeof rowLayout>): Rect[] => {
      const ex = expandedRef.current;
      if (ex !== null) {
        const tw = L.mobile ? 48 : 64;
        const th = L.mobile ? 34 : 44;
        const tg = 6;
        const m = n - 1;
        const stripW = m * tw + (m - 1) * tg;
        const sx = (W - stripW) / 2;
        return images.map((_, i) => {
          if (i === ex) {
            // Full-bleed only when that doesn't stretch the photo much
            // past its real size; otherwise show the whole photo, fitted
            // and centred, which keeps small uploads from going soft.
            const nat = natural.current[i];
            // Also fit when full-bleed would crop away a big part of the
            // photo (a landscape shot on a portrait phone, say).
            const coverSc = nat ? Math.max(W / nat.w, H / nat.h) : 0;
            const containSc = nat ? Math.min(W / nat.w, H / nat.h) : 0;
            if (nat && (coverSc > 1.35 || coverSc / containSc > 1.4)) {
              // Fit between the top chrome and the thumbnail strip, as
              // big as the photo can go before it turns to mush. The
              // blurred copy of it behind (.pr-backdrop) fills the rest.
              const top = L.mobile ? 72 : 84;
              const bottom = L.mobile ? 70 : 92;
              const availW = W - (L.mobile ? 24 : W * 0.1);
              const availH = H - top - bottom;
              const sc = Math.min(availW / nat.w, availH / nat.h, 2.4);
              const w = nat.w * sc;
              const h = nat.h * sc;
              const x = (W - w) / 2;
              const y = top + (availH - h) / 2;
              return { x, y, w, h, iw: w, ih: h, ix: 0, iy: 0, dim: 0 };
            }
            return { x: 0, y: 0, w: W, h: H, iw: W, ih: H, ix: 0, iy: 0, dim: 0 };
          }
          const slot = i < ex ? i : i - 1;
          const x = sx + slot * (tw + tg);
          const y = H - th - (L.mobile ? 18 : 24);
          return { x, y, w: tw, h: th, iw: tw, ih: th, ix: 0, iy: 0, dim: 0.35 };
        });
      }
      const y0 = (H - L.ch) / 2 + (L.mobile ? 10 : 18);
      return images.map((_, i) => {
        const baseX = L.startX + i * (L.cw + L.gap) - scrollS;
        const centre = baseX + L.cw / 2;
        const d = clamp((centre - W / 2) / (W / 2), -1.4, 1.4);
        const ad = Math.min(1, Math.abs(d));
        // Cards recede a little away from centre: smaller and dimmer.
        const sc = 1 - 0.07 * ad * ad;
        const w = L.cw * sc;
        const h = L.ch * sc;
        const x = baseX + (L.cw - w) / 2;
        const y = y0 + (L.ch - h) / 2;
        // The photo is wider than its card and slides against it.
        const iw = w * 1.38;
        const ih = h * 1.04;
        const ix = (w - iw) / 2 - d * ((iw - w) / 2);
        const iy = (h - ih) / 2;
        return { x, y, w, h, iw, ih, ix, iy, dim: 0.28 * ad };
      });
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const L = rowLayout(W, H, n);

      // Momentum, then ease the visible scroll toward the target.
      if (!dragging && Math.abs(velocity) > 5) {
        scrollTarget.current += velocity * dt;
        velocity *= Math.exp(-dt * 4.5);
      } else if (!dragging) {
        velocity = 0;
      }
      scrollTarget.current = clamp(scrollTarget.current, 0, L.maxScroll);
      scrollS += (scrollTarget.current - scrollS) * (1 - Math.exp(-dt * 11));

      const T = targets(L);
      const morphing = now - modeChangedAt.current < 1100;
      for (let i = 0; i < n; i++) {
        const t = T[i];
        const el = cardRefs.current[i];
        const box = imgRefs.current[i];
        const shade = shadeRefs.current[i];
        if (!el || !box || !shade) continue;

        // Opening: cards slide in from the right, one after another.
        let r = rects[i];
        if (!r || now - opened < i * 55) {
          r = { ...t, x: t.x + W * 0.75 };
          rects[i] = r;
        }
        const rate = morphing ? 6.5 : now - opened < 1600 ? 6 : 24;
        const k = 1 - Math.exp(-dt * rate);
        r.x += (t.x - r.x) * k;
        r.y += (t.y - r.y) * k;
        r.w += (t.w - r.w) * k;
        r.h += (t.h - r.h) * k;
        r.iw += (t.iw - r.iw) * k;
        r.ih += (t.ih - r.ih) * k;
        r.ix += (t.ix - r.ix) * k;
        r.iy += (t.iy - r.iy) * k;
        r.dim += (t.dim - r.dim) * k;

        // Keep the photo covering its card mid-morph.
        const cover = Math.max(r.w / r.iw, r.h / r.ih, 1);
        const iw = r.iw * cover;
        const ih = r.ih * cover;
        const ix = clamp(r.ix - (iw - r.iw) / 2, r.w - iw, 0);
        const iy = clamp(r.iy - (ih - r.ih) / 2, r.h - ih, 0);

        el.style.transform = `translate3d(${r.x.toFixed(2)}px, ${r.y.toFixed(2)}px, 0)`;
        el.style.width = `${r.w.toFixed(2)}px`;
        el.style.height = `${r.h.toFixed(2)}px`;
        el.style.zIndex = expandedRef.current === i ? "20" : expandedRef.current !== null ? "30" : "1";
        box.style.transform = `translate3d(${ix.toFixed(2)}px, ${iy.toFixed(2)}px, 0)`;
        box.style.width = `${iw.toFixed(2)}px`;
        box.style.height = `${ih.toFixed(2)}px`;
        shade.style.opacity = r.dim.toFixed(3);
      }

      // Which card is nearest centre, for the counter.
      if (expandedRef.current === null) {
        const idx = clamp(Math.round((scrollS + W / 2 - L.startX - L.cw / 2) / (L.cw + L.gap)), 0, n - 1);
        if (idx !== lastReported) {
          lastReported = idx;
          setCurrent(idx);
        }
      } else {
        lastReported = -1;
      }

      raf = requestAnimationFrame(tick);
    };

    const onWheel = (e: WheelEvent) => {
      if (expandedRef.current !== null) return;
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      scrollTarget.current += d * (e.deltaMode === 1 ? 32 : 1) * 1.1;
      velocity = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      if (!dragging) {
        const ax = Math.abs(e.clientX - startX);
        if (ax < 6 || ax < Math.abs(e.clientY - startY)) return;
        dragging = true;
        draggedRef.current = true;
      }
      const now = performance.now();
      const dx = e.clientX - lastX;
      scrollTarget.current -= dx;
      const dtm = Math.max(1, now - lastT);
      velocity += ((-dx / dtm) * 1000 - velocity) * 0.4;
      lastX = e.clientX;
      lastT = now;
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      if (performance.now() - lastT > 90) velocity = 0;
      if (dragging) {
        // Throw: glide by the release velocity, then settle on the
        // nearest card so a photo always ends up centred.
        const L = rowLayout(W, H, n);
        const projected = scrollTarget.current + velocity * 0.28;
        const i = clamp(Math.round((projected + W / 2 - L.startX - L.cw / 2) / (L.cw + L.gap)), 0, n - 1);
        scrollTarget.current = L.startX + i * (L.cw + L.gap) + L.cw / 2 - W / 2;
        velocity = 0;
      }
      dragging = false;
      pointerId = -1;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    const onDown = (e: PointerEvent) => {
      if (expandedRef.current !== null || e.button !== 0) return;
      pointerId = e.pointerId;
      dragging = false;
      draggedRef.current = false;
      startX = lastX = e.clientX;
      startY = e.clientY;
      lastT = performance.now();
      velocity = 0;
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    };
    const onResize = () => {
      W = root.clientWidth;
      H = root.clientHeight;
    };

    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onResize);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [images, n]);

  const scrollToCard = (i: number) => {
    const root = rootRef.current;
    if (!root) return;
    const W = root.clientWidth;
    const L = rowLayout(W, root.clientHeight, n);
    scrollTarget.current = L.startX + i * (L.cw + L.gap) + L.cw / 2 - W / 2;
  };

  const collapse = (to: number) => {
    scrollToCard(to);
    setExpanded(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (expanded !== null) collapse(expanded);
        else onClose();
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const step = e.key === "ArrowRight" ? 1 : -1;
        if (expanded !== null) setExpanded((expanded + step + n) % n);
        else scrollToCard(clamp(current + step, 0, n - 1));
        return;
      }
      if (e.key === "Tab") {
        const root = rootRef.current;
        if (!root) return;
        const f = root.querySelectorAll<HTMLElement>("button");
        if (f.length === 0) return;
        const first = f[0];
        const lastEl = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded, current, n, onClose]);

  const shown = expanded ?? current;
  const caption = images[shown]?.caption;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Photos of ${address}`}
      tabIndex={-1}
      className={`pr ${closing ? "is-closing" : ""}`}
    >
      {/* Ambient backdrop: the open photo, heavily blurred and dimmed,
          filling the screen behind it, so a photo that can't go
          full-bleed sits in its own light instead of a black void.
          Switching photos blurs one backdrop into the next, the transition
          from the reference's thumbnail-strip section: the outgoing layer
          dissolves into an even heavier blur as the incoming one comes up
          out of it. Every layer stays mounted (each is a tiny 96px image)
          so the next one is already loaded and both halves can overlap. */}
      <div className={`pr-backdrop ${expanded !== null ? "is-shown" : ""}`} aria-hidden="true">
        {images.map((img, i) => (
          <div key={img.url + i} className={`pr-backdrop-img ${i === expanded ? "is-in" : ""}`}>
            <Image src={img.url} alt="" fill sizes="96px" loading="eager" className="object-cover" />
          </div>
        ))}
      </div>
      {images.map((img, i) => (
        <button
          key={img.url + i}
          ref={(el) => {
            cardRefs.current[i] = el;
          }}
          type="button"
          className="pr-card"
          aria-label={
            expanded === i ? "Back to all photos" : `Open photo ${i + 1} of ${n}${img.caption ? `: ${img.caption}` : ""}`
          }
          onClick={() => {
            if (draggedRef.current) {
              draggedRef.current = false;
              return;
            }
            if (expanded === i) collapse(i);
            else setExpanded(i);
          }}
          style={{ transform: "translate3d(200vw, 0, 0)" }}
        >
          <div
            ref={(el) => {
              imgRefs.current[i] = el;
            }}
            className="pr-img"
          >
            <div className="absolute" style={cropStyle(crops[i])}>
              <Image
                src={img.url}
                alt={img.caption || `${address}, photo ${i + 1}`}
                fill
                quality={90}
                sizes="100vw"
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  const crop = detectMat(el);
                  natural.current[i] = {
                    w: el.naturalWidth * (1 - (crop ? crop.l + crop.r : 0)),
                    h: el.naturalHeight * (1 - (crop ? crop.t + crop.b : 0)),
                  };
                  if (crop) setCrops((c) => ({ ...c, [i]: crop }));
                }}
                priority={i < 3}
                className="object-cover"
              />
            </div>
          </div>
          <div
            ref={(el) => {
              shadeRefs.current[i] = el;
            }}
            className="pr-shade"
            style={{ opacity: 0 }}
          />
        </button>
      ))}

      {caption && <p className={`pr-caption ${expanded !== null ? "is-shown" : ""}`}>{caption}</p>}

      <div className="pr-chrome left-4 top-5 md:left-8 md:top-7">
        <p className="font-medium uppercase tracking-[0.16em]">{address}</p>
        <p className="mt-1 tabular-nums opacity-70">
          {String(shown + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
        </p>
      </div>

      <div className="pr-chrome right-4 top-4 flex gap-2 md:right-8 md:top-6">
        {expanded !== null && (
          <button type="button" className="pr-btn" onClick={() => collapse(expanded)}>
            All photos
          </button>
        )}
        <button type="button" className="pr-btn" onClick={onClose}>
          Close
        </button>
      </div>

      {expanded === null && n > 1 && (
        <p className="pr-chrome bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap opacity-60 md:bottom-7">
          Drag or scroll &middot; click a photo
        </p>
      )}
    </div>
  );
}

type Crop = { l: number; t: number; r: number; b: number };

// Positions the photo inside its box so a trimmed mat falls outside it.
function cropStyle(c?: Crop): React.CSSProperties {
  if (!c) return { inset: 0 };
  const w = 1 - c.l - c.r;
  const h = 1 - c.t - c.b;
  return {
    left: `${(-c.l / w) * 100}%`,
    top: `${(-c.t / h) * 100}%`,
    width: `${100 / w}%`,
    height: `${100 / h}%`,
  };
}

// Finds a near-white border baked into the photo (an old print-style mat)
// by walking in from each edge along several lines. Returns the border on
// each side as a fraction of the image, or null when there isn't a clear
// one on all four sides.
function detectMat(img: HTMLImageElement): Crop | null {
  try {
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    if (!W || !H) return null;
    const scale = Math.min(1, 900 / Math.max(W, H));
    const cw = Math.round(W * scale);
    const ch = Math.round(H * scale);
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, cw, ch);
    const d = ctx.getImageData(0, 0, cw, ch).data;
    const light = (x: number, y: number) => {
      const k = (y * cw + x) * 4;
      return d[k] > 228 && d[k + 1] > 228 && d[k + 2] > 228;
    };
    const max = 0.08;
    const lines = [0.2, 0.35, 0.5, 0.65, 0.8];
    const run = (len: number, at: (n: number) => boolean) => {
      let n = 0;
      while (n < len && at(n)) n++;
      return n;
    };
    const side = (horizontal: boolean, fromEnd: boolean) => {
      const len = Math.floor((horizontal ? cw : ch) * max) + 1;
      let best = Infinity;
      for (const f of lines) {
        const r = run(len, (n) => {
          if (horizontal) {
            const y = Math.round(ch * f);
            return light(fromEnd ? cw - 1 - n : n, y);
          }
          const x = Math.round(cw * f);
          return light(x, fromEnd ? ch - 1 - n : n);
        });
        best = Math.min(best, r);
      }
      return best >= len ? -1 : best; // -1: light all the way in, not a mat
    };
    const l = side(true, false);
    const r = side(true, true);
    const t = side(false, false);
    const b = side(false, true);
    if ([l, r, t, b].some((v) => v < 2)) return null;
    // A couple of extra px past the mat catches its anti-aliased edge.
    const pad = 2;
    return { l: (l + pad) / cw, r: (r + pad) / cw, t: (t + pad) / ch, b: (b + pad) / ch };
  } catch {
    return null;
  }
}
