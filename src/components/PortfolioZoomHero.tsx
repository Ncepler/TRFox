"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import type { Project, ProjectImage } from "@/data/projects";
import PhotoRowDialog from "@/components/PhotoRow";

/* ------------------------------------------------------------------
   The opening of the site, in place of the scroll-scrubbed Higgsfield
   video (still at src/components/ScrubHero.tsx, untouched -- swap the
   import back in src/app/page.tsx to bring it back).

   Rebuilt from the "Portfolio zoom" preloader in the "7 preloaders"
   reference, studied frame by frame:

     - A dense grid of project photos in five columns. On load the
       columns slide in from opposite edges -- the centre column and the
       outer pair rise, the two between them fall -- each tile with its
       own stagger, decelerating into place.
     - Then it dives into one tile: the grid grows around it, its
       neighbours get pushed off screen, and the tile's frame opens up
       faster than the photo inside it, until it's the full-bleed hero
       with the project title over it.

   Unlike the reference (a timed preloader), the dive here is driven by
   scroll, and the whole grid lives in real depth: every column sits at
   its own distance from one perspective camera, and every tile is
   projected through that camera on every frame. So scrolling, moving
   the pointer, and the dive itself all produce true parallax -- nearer
   columns travel faster and sit brighter, farther ones lag and dim --
   and each photo also drifts inside its own frame. Tile sizes are
   written in px, never by scaling a rasterised parent, so photos are
   always drawn at the size they appear (that's what kept them sharp).
   ------------------------------------------------------------------ */

const D = 1000; // camera-to-grid distance; tile depths are multiples of it

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

type Variant = "desktop" | "mobile";

const CONFIG: Record<
  Variant,
  { cols: number; colW: number; gapX: number; gapY: number; rows: number; depths: number[]; phases: number[] }
> = {
  // colW/gaps are fractions of viewport width. Depths are distance from
  // the camera relative to the target column (1): the columns either
  // side of centre sit nearer, the outer ones farther.
  desktop: {
    cols: 5,
    colW: 0.205,
    gapX: 0.017,
    gapY: 0.028,
    rows: 8,
    depths: [1.16, 0.9, 1, 0.86, 1.12],
    phases: [0.42, -0.31, 0, 0.27, -0.46],
  },
  mobile: {
    cols: 3,
    colW: 0.4,
    gapX: 0.035,
    gapY: 0.045,
    rows: 12,
    depths: [0.88, 1, 1.14],
    phases: [-0.36, 0, 0.3],
  },
};

// Height/width per tile, cycled per column so nothing lines up in rows.
const ASPECTS = [0.64, 0.82, 0.62, 1.18, 0.7, 0.92, 0.6, 1.05, 0.75];
const TARGET_ASPECT = 0.66;

const ENTRANCE_MS = 1500;

type TileDef = {
  key: string;
  col: number;
  row: number;
  aspect: number;
  image: ProjectImage;
  isTarget: boolean;
};

type TileGeo = {
  wx: number;
  wy: number;
  ww: number;
  wh: number;
  restW: number;
  restH: number;
  Z: number;
  dir: number;
  delay: number;
  shade: number;
};

type Geometry = {
  W: number;
  H: number;
  tiles: TileGeo[];
  targetIndex: number;
  Sf: number;
  A: number;
};

function hash(a: number, b: number) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function buildTiles(variant: Variant, featured: Project, pool: ProjectImage[]): TileDef[] {
  const { cols, rows } = CONFIG[variant];
  const centre = (cols - 1) / 2;
  const targetRow = Math.floor(rows / 2);
  const tiles: TileDef[] = [];
  let n = 0;
  for (let col = 0; col < cols; col++) {
    for (let row = 0; row < rows; row++) {
      const isTarget = col === centre && row === targetRow;
      const image = isTarget ? featured.images![0] : pool[(n * 5 + col * 3) % pool.length];
      tiles.push({
        key: `${col}-${row}`,
        col,
        row,
        aspect: isTarget ? TARGET_ASPECT : ASPECTS[(row + col * 4) % ASPECTS.length],
        image,
        isTarget,
      });
      n++;
    }
  }
  return tiles;
}

function measure(variant: Variant, defs: TileDef[], W: number, H: number): Geometry {
  const cfg = CONFIG[variant];
  const centre = (cfg.cols - 1) / 2;
  const colW = W * cfg.colW;
  const gapX = W * cfg.gapX;
  const gapY = W * cfg.gapY;
  const targetRow = Math.floor(cfg.rows / 2);

  // Stack each column top to bottom, then slide it so the target sits
  // just below centre and every other column is out of step with it.
  const rest: { x: number; y: number; w: number; h: number }[] = [];
  for (let col = 0; col < cfg.cols; col++) {
    const colDefs = defs.filter((d) => d.col === col);
    let y = 0;
    const ys = colDefs.map((d) => {
      const h = colW * d.aspect;
      const top = y;
      y += h + gapY;
      return { top, h };
    });
    const anchor = ys[targetRow];
    const anchorCentre = anchor.top + anchor.h / 2;
    const want = col === centre ? H * 0.54 : H * 0.5 + cfg.phases[col] * colW;
    const shift = want - anchorCentre;
    const x = W / 2 + (col - centre) * (colW + gapX);
    ys.forEach(({ top, h }) => rest.push({ x, y: top + shift + h / 2, w: colW, h }));
  }

  let targetIndex = 0;
  const tiles = defs.map((d, i) => {
    if (d.isTarget) targetIndex = i;
    const r = rest[i];
    const depth = cfg.depths[d.col];
    const Z = depth * D;
    const dist = Math.abs(d.col - centre);
    return {
      // World coordinates, chosen so that at rest (camera at the origin)
      // each tile projects exactly onto its laid-out screen rect.
      wx: ((r.x - W / 2) * Z) / D,
      wy: ((r.y - H / 2) * Z) / D,
      ww: (r.w * Z) / D,
      wh: (r.h * Z) / D,
      restW: r.w,
      restH: r.h,
      Z,
      dir: dist % 2 === 0 ? -1 : 1,
      delay: dist * 90 + hash(d.col, d.row) * 420,
      // Farther columns sit dimmer: an atmospheric depth cue.
      shade: clamp((depth - 0.9) * 1.5, 0, 0.32),
    };
  });

  const t = tiles[targetIndex];
  return { W, H, tiles, targetIndex, Sf: W / t.restW, A: H * 0.34 };
}

type Props = {
  projects: Project[];
};

export default function PortfolioZoomHero({ projects }: Props) {
  const withImages = useMemo(
    () => projects.filter((p) => p.images && p.images.length > 0),
    [projects]
  );
  const featured = withImages[0];

  const pool = useMemo(() => {
    if (!featured) return [];
    const seen = new Set<string>([featured.images![0].url]);
    const out: ProjectImage[] = [];
    // First photo of every project first, then the rest, so the grid
    // shows the widest spread of work before repeating anything.
    const maxLen = Math.max(...withImages.map((p) => p.images!.length));
    for (let i = 0; i < maxLen; i++) {
      for (const p of withImages) {
        const img = p.images![i];
        if (img && !seen.has(img.url)) {
          seen.add(img.url);
          out.push(img);
        }
      }
    }
    return out.length > 0 ? out : featured.images!;
  }, [featured, withImages]);

  const [variant, setVariant] = useState<Variant>("desktop");
  const [reduced, setReduced] = useState(false);
  const [landed, setLanded] = useState(false);
  const [everLanded, setEverLanded] = useState(false);
  const [active, setActive] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  // Natural size of each landing photo as served (the optimizer never
  // upscales, so this is the most detail we have) and the viewport size,
  // for deciding which photos can fill the screen without going soft.
  const [nat, setNat] = useState<Record<number, { w: number; h: number }>>({});
  const [vp, setVp] = useState({ w: 1440, h: 900 });
  const activeRef = useRef(0);
  activeRef.current = active;

  const defs = useMemo(
    () => (featured ? buildTiles(variant, featured, pool) : []),
    [variant, featured, pool]
  );

  const sectionRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<(HTMLDivElement | null)[]>([]);
  const imgRefs = useRef<(HTMLDivElement | null)[]>([]);
  const shadeRefs = useRef<(HTMLDivElement | null)[]>([]);
  const landingRef = useRef<HTMLDivElement>(null);
  const loadbarRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLDivElement>(null);
  const cueRef = useRef<HTMLDivElement>(null);
  const cueLabelRef = useRef<HTMLSpanElement>(null);
  const landedRef = useRef(false);

  useEffect(() => {
    const mq = matchMedia("(min-width: 768px)");
    const rm = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setVariant(mq.matches ? "desktop" : "mobile");
      setReduced(rm.matches);
    };
    sync();
    const onVp = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    onVp();
    window.addEventListener("resize", onVp);
    mq.addEventListener("change", sync);
    rm.addEventListener("change", sync);
    return () => {
      window.removeEventListener("resize", onVp);
      mq.removeEventListener("change", sync);
      rm.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    if (reduced || defs.length === 0) return;
    const section = sectionRef.current;
    const stage = stageRef.current;
    if (!section || !stage) return;

    let geo = measure(variant, defs, stage.clientWidth, stage.clientHeight);
    let raf = 0;
    let last = performance.now();
    const start = last;
    let visible = true;
    let pS = -1; // smoothed scroll progress; -1 = not yet initialised
    let mx = 0;
    let my = 0;
    let mxS = 0;
    let myS = 0;
    let dirty = true;
    let lastSig = "";
    let lastP = 0;
    let lastMove = 0;
    let cueOp = 0;

    const onResize = () => {
      geo = measure(variant, defs, stage.clientWidth, stage.clientHeight);
      dirty = true;
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      mx = (e.clientX / window.innerWidth) * 2 - 1;
      my = (e.clientY / window.innerHeight) * 2 - 1;
    };

    const render = (now: number) => {
      const { W, H, tiles, targetIndex, Sf, A } = geo;
      const elapsed = now - start;

      // Dive progress: starts after a little scroll, lands with a
      // stretch of scroll left over to sit on the full-bleed hero.
      const e = clamp((pS - 0.1) / 0.66);
      const eZ = easeInOutCubic(e);
      const pre = smooth(0, 0.12, pS);
      const s = Math.pow(Sf, eZ) * lerp(1 + 0.06 * pre, 1, eZ);
      const target = tiles[targetIndex];
      const Zc = target.Z - D / s;

      const entr = (t: TileGeo) =>
        t.dir * H * 1.25 * (1 - easeOutExpo(clamp((elapsed - t.delay) / ENTRANCE_MS)));
      const offY = (t: TileGeo) => t.dir * A * pS + entr(t);

      const eCam = easeInOutCubic(clamp(e * 1.12));
      const camX = lerp(0, target.wx, eCam) + mxS * 34 * (1 - e);
      const camY = lerp(0, target.wy + offY(target), eCam) + myS * 22 * (1 - e);
      const m = easeInOutCubic(smooth(0.25, 1, e));
      const others = 1 - smooth(0.78, 0.96, e);

      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        const el = tileRefs.current[i];
        const box = imgRefs.current[i];
        const shade = shadeRefs.current[i];
        if (!el || !box || !shade) continue;
        const isTarget = i === targetIndex;
        const Zr = t.Z - Zc;
        if (!isTarget && (Zr < D * 0.14 || others <= 0.001)) {
          el.style.visibility = "hidden";
          continue;
        }
        const k = D / Zr;
        const cx = W / 2 + (t.wx - camX) * k;
        const cy = H / 2 + (t.wy + offY(t) - camY) * k;
        const fw = t.ww * k;
        let fh = t.wh * k;
        if (isTarget) fh *= lerp(1, H / (t.restH * Sf), m);

        if (cx + fw / 2 < -60 || cx - fw / 2 > W + 60 || cy + fh / 2 < -60 || cy - fh / 2 > H + 60) {
          el.style.visibility = "hidden";
          continue;
        }
        el.style.visibility = "visible";
        el.style.transform = `translate3d(${(cx - fw / 2).toFixed(2)}px, ${(cy - fh / 2).toFixed(2)}px, 0)`;
        el.style.width = `${fw.toFixed(2)}px`;
        el.style.height = `${fh.toFixed(2)}px`;

        // Photo-in-frame parallax: the photo is larger than its frame
        // and lags behind the frame's own motion across the screen.
        const parX = clamp((W / 2 - cx) / (W * 0.6), -1, 1);
        const parY = clamp((H / 2 - cy) / (H * 0.6), -1, 1);
        let iw: number;
        let ih: number;
        let pull = 1;
        if (isTarget) {
          // Sized to the final full-bleed frame, scaled by the camera,
          // and starting a little zoomed in so the frame opens up faster
          // than the photo grows -- the reveal from the reference.
          const bw = (W * s) / Sf;
          const bh = (H * s) / Sf;
          const cover = Math.max(fw / bw, fh / bh);
          const kk = Math.max(cover, lerp(1.24, 1, easeOutCubic(e)));
          iw = bw * kk;
          ih = bh * kk;
          pull = 1 - e;
          el.style.opacity = "1";
          shade.style.opacity = (t.shade * (1 - e)).toFixed(3);
        } else {
          iw = fw * 1.16;
          ih = fh * 1.32;
          el.style.opacity = others.toFixed(3);
          shade.style.opacity = Math.min(0.75, t.shade + e * 0.35).toFixed(3);
        }
        const left = (fw - iw) / 2 + parX * ((iw - fw) / 2) * pull;
        const top = (fh - ih) / 2 + parY * ((ih - fh) / 2) * pull;
        box.style.transform = `translate3d(${left.toFixed(2)}px, ${top.toFixed(2)}px, 0)`;
        box.style.width = `${iw.toFixed(2)}px`;
        box.style.height = `${ih.toFixed(2)}px`;
      }

      if (counterRef.current) {
        const c = clamp(elapsed / (ENTRANCE_MS * 0.9));
        counterRef.current.textContent = `${Math.round(easeOutCubic(c) * 100)}%`;
        counterRef.current.style.opacity = (1 - smooth(ENTRANCE_MS * 0.95, ENTRANCE_MS * 1.25, elapsed)).toFixed(3);
      }
      if (loadbarRef.current) {
        loadbarRef.current.style.transform = `scaleX(${smooth(0.8, 0.97, e).toFixed(4)})`;
        loadbarRef.current.style.opacity = (1 - smooth(0.975, 1, e)).toFixed(3);
      }
      if (landingRef.current) {
        landingRef.current.style.opacity = smooth(0.9, 1, e).toFixed(3);
      }
      const nowLanded = e > 0.96;
      if (nowLanded !== landedRef.current) {
        landedRef.current = nowLanded;
        setLanded(nowLanded);
        if (nowLanded) setEverLanded(true);
      }
      // Scrolled back up into the dive: the tile flies out on the photo
      // the dive started from, never a fitted thumbnail pick.
      if (e < 0.85 && activeRef.current !== 0) setActive(0);
    };

    const tick = (now: number) => {
      const dt = Math.min(0.064, (now - last) / 1000);
      last = now;

      const rect = section.getBoundingClientRect();
      const total = Math.max(1, rect.height - stage.clientHeight);
      const p = clamp(-rect.top / total);
      pS = pS < 0 ? p : pS + (p - pS) * (1 - Math.exp(-dt * 7));
      if (Math.abs(p - pS) < 0.0001) pS = p;
      mxS += (mx - mxS) * (1 - Math.exp(-dt * 3.5));
      myS += (my - myS) * (1 - Math.exp(-dt * 3.5));

      // "Scroll" cue. Anyone who didn't build this has no reason to know
      // the page scrolls into the grid, so it says so: it comes up while
      // the grid is still flying in, hides while they're scrolling, and
      // comes back as "Keep scrolling" if they stop before the dive has
      // landed. Run here rather than in render() so it can reappear while
      // the page is otherwise idle.
      if (Math.abs(p - lastP) > 0.0004) lastMove = now;
      lastP = p;
      const eNow = clamp((pS - 0.1) / 0.66);
      const idle = now - lastMove > 1300;
      // Also shown once landed (until the page starts moving on), so it's
      // clear there's more below the hero.
      const wantCue = now - start > ENTRANCE_MS * 0.75 && pS < 0.985 && (pS < 0.015 || idle);
      cueOp += ((wantCue ? 1 : 0) - cueOp) * (1 - Math.exp(-dt * (wantCue ? 3 : 9)));
      if (cueRef.current) {
        cueRef.current.style.opacity = cueOp.toFixed(3);
        cueRef.current.style.visibility = cueOp < 0.01 ? "hidden" : "visible";
      }
      const label = pS < 0.015 || eNow >= 0.94 ? "Scroll" : "Keep scrolling";
      if (cueRef.current) cueRef.current.classList.toggle("is-landed", eNow >= 0.94);
      if (cueLabelRef.current && cueLabelRef.current.textContent !== label) {
        cueLabelRef.current.textContent = label;
      }

      const entering = now - start < ENTRANCE_MS * 1.7 + 600;
      const sig = `${pS.toFixed(5)}|${mxS.toFixed(4)}|${myS.toFixed(4)}`;
      if (visible && (dirty || entering || sig !== lastSig)) {
        render(now);
        lastSig = sig;
        dirty = false;
      }
      raf = requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) dirty = true;
    });
    io.observe(section);
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointer, { passive: true });
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [variant, defs, reduced]);

  if (!featured) {
    return (
      <div id="hero" data-cinematic="true" className="pz -mt-20">
        <div className="flex h-[100svh] flex-col items-center justify-center px-6 text-center">
          <Image src="/text-logo-white.png" alt="TRFox Contracting" width={248} height={145} priority className="h-auto w-44" />
          <p className="mt-6 max-w-[36ch] text-sm opacity-70">
            Project photos go here once they&rsquo;re added in the admin.
          </p>
        </div>
      </div>
    );
  }

  const photos = featured.images!;

  const landing = (
    <>
      <div className="pz-landing-scrim" />
      <div className="pz-title">
        {featured.area && (
          <p className="text-[0.6875rem] font-medium uppercase tracking-[0.2em] opacity-80">{featured.area}</p>
        )}
        <h1 className="mt-3 text-[clamp(2rem,5.2vw,4.25rem)] font-medium leading-[1.02] tracking-[-0.035em]">
          {featured.address}
        </h1>
        <div className="mt-7 flex items-center justify-center gap-5">
          <button type="button" className="pz-btn" onClick={() => setViewerOpen(true)}>
            View project
          </button>
          <Link href="/projects" className="hero-link-underline text-sm">
            All projects
          </Link>
        </div>
      </div>
      {photos.length > 1 && (
        <div className="pz-thumbs" role="group" aria-label={`Photos of ${featured.address}`}>
          {photos.map((p, i) => (
            <button
              key={p.url + i}
              type="button"
              className="pz-thumb"
              aria-label={`Show photo ${i + 1} of ${photos.length}`}
              aria-current={i === active}
              onClick={() => setActive(i)}
            >
              <Image src={p.url} alt="" fill sizes="64px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </>
  );

  const viewer = (
    <PhotoRowDialog
      open={viewerOpen}
      onClose={() => setViewerOpen(false)}
      address={featured.address}
      images={photos}
    />
  );

  // Photo 0 is the one the dive lands on and is picked for its size, so it
  // always fills. Any other photo fills only if that wouldn't stretch it
  // past what it holds up at; otherwise it's shown whole, at most 2.4x its
  // served size, over a heavily blurred copy of itself (same rule as the
  // photo viewer).
  const landingPhoto = (p: ProjectImage, pi: number) => {
    const n = nat[pi];
    let fit = false;
    if (pi !== 0 && n) {
      const cover = Math.max(vp.w / n.w, vp.h / n.h);
      const contain = Math.min(vp.w / n.w, vp.h / n.h);
      fit = cover > 1.35 || cover / contain > 1.4;
    }
    const onLoad = (ev: SyntheticEvent<HTMLImageElement>) => {
      const img = ev.currentTarget;
      if (!img.naturalWidth) return;
      setNat((prev) =>
        prev[pi]?.w === img.naturalWidth && prev[pi]?.h === img.naturalHeight
          ? prev
          : { ...prev, [pi]: { w: img.naturalWidth, h: img.naturalHeight } }
      );
    };
    return (
      <div key={p.url + pi} className={`pz-fadeimg ${pi === active ? "" : "is-off"}`} style={{ opacity: pi === active ? 1 : 0 }}>
        {fit && (
          <div className="pz-ambient" aria-hidden="true">
            <Image src={p.url} alt="" fill sizes="96px" className="object-cover" />
          </div>
        )}
        <div
          className={fit ? "pz-fit" : "pz-full"}
          style={fit && n ? { maxWidth: n.w * 2.4, maxHeight: n.h * 2.4 } : undefined}
        >
          <Image
            src={p.url}
            alt={p.caption || featured.address}
            fill
            priority={pi === 0}
            quality={90}
            sizes="100vw"
            className={fit ? "object-contain" : "object-cover"}
            onLoad={onLoad}
          />
        </div>
      </div>
    );
  };

  if (reduced) {
    return (
      <div id="hero" data-cinematic="true" className="pz -mt-20">
        <div className="relative h-[100svh] overflow-hidden">
          {photos.map((p, i) => landingPhoto(p, i))}
          <div className="pz-landing is-live" style={{ opacity: 1 }}>
            {landing}
          </div>
        </div>
        {viewer}
      </div>
    );
  }

  return (
    <div id="hero" data-cinematic="true" ref={sectionRef} className="pz -mt-20" style={{ height: "380svh" }}>
      <div ref={stageRef} className="pz-stage">
        {defs.map((d, i) => {
          const depthZ = CONFIG[variant].depths[d.col];
          return (
            <div
              key={d.key}
              ref={(el) => {
                tileRefs.current[i] = el;
              }}
              className="pz-tile"
              aria-hidden={!d.isTarget}
              style={{
                visibility: "hidden",
                // Nearer columns paint over farther ones; the target
                // always on top so nothing crosses it on the way in.
                zIndex: d.isTarget ? 100 : Math.round((2 - depthZ) * 20),
              }}
            >
              <div
                ref={(el) => {
                  imgRefs.current[i] = el;
                }}
                className="pz-img"
              >
                {d.isTarget ? (
                  photos.map((p, pi) =>
                    pi === 0 || pi === active || everLanded ? landingPhoto(p, pi) : null
                  )
                ) : (
                  <Image
                    src={d.image.url}
                    alt=""
                    fill
                    sizes={variant === "desktop" ? "34vw" : "70vw"}
                    className="object-cover"
                  />
                )}
              </div>
              <div
                ref={(el) => {
                  shadeRefs.current[i] = el;
                }}
                className="pz-shade"
                style={{ opacity: 0 }}
              />
            </div>
          );
        })}

        <div ref={counterRef} className="pz-counter" aria-hidden="true">
          0%
        </div>
        <div ref={loadbarRef} className="pz-loadbar" aria-hidden="true" />
        <div ref={cueRef} className="pz-cue" aria-hidden="true" style={{ opacity: 0, visibility: "hidden" }}>
          <span ref={cueLabelRef} className="pz-cue-label">
            Scroll
          </span>
          <span className="pz-cue-line" />
        </div>

        <div ref={landingRef} className={`pz-landing ${landed ? "is-live" : ""}`} aria-hidden={!landed}>
          {landing}
        </div>
      </div>
      {viewer}
    </div>
  );
}
