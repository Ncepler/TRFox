"use client";

import Image from "next/image";
import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Project } from "@/data/projects";
import PhotoRow from "@/components/PhotoRow";

/* ------------------------------------------------------------------
   The new opening of the site, in place of the scroll-scrubbed
   Higgsfield video (still at src/components/ScrubHero.tsx, untouched --
   swap the import back in src/app/page.tsx to bring it back).

   Copied from the "Portfolio zoom" preloader in the "7 preloaders that
   don't feel like AI slop" reference video, frame by frame:

     1. An already-loaded hero holds for a beat (the resting PhotoRow,
        see below -- it's mounted underneath from the very first frame).
     2. Cut to black. Thumbnails of VARYING SIZES fade in at SCATTERED,
        non-grid-aligned positions -- a masonry/confetti mosaic, never a
        tidy 3x3.
     3. The whole mosaic dives, fast and accelerating, toward one tile.
        Tiles move at visibly different rates as they go -- real
        parallax, not a flat scale-from-center -- and a thin white
        loading-bar flash crosses the very top edge right as it converges.
     4. It resolves exactly onto the full-bleed hero view: one large
        photo with a title overlay and the rest of that project's shots
        compressed to slivers beside it -- which is just the resting
        state of PhotoRow for the featured project.

   The dive is real FLIP (First-Last-Invert-Play): the target tile's
   transform is computed from its OWN measured rect vs. the ACTUAL
   destination rect of PhotoRow's active panel (always mounted
   underneath, just covered by this overlay), so it lands pixel-exact
   rather than guessing at a fixed scale factor. The other tiles don't
   converge anywhere -- they drift further along the same line from the
   stage's centre through their own scattered position, and fade, which
   is what makes it read as a camera diving past them rather than
   everything zooming uniformly.
   ------------------------------------------------------------------ */

type TileSpot = { top: number; left: number; width: number; height: number };

// Percentages of the stage. Deliberately irregular -- no two widths or
// heights match, nothing sits on a shared row/column line. Index 3 is
// the dive target: roughly central, so the FLIP displacement reads as a
// dive forward rather than a long diagonal pan.
const SCATTER_LAYOUT: TileSpot[] = [
  { top: 10, left: 5, width: 19, height: 27 },
  { top: 58, left: 3, width: 15, height: 21 },
  { top: 16, left: 28, width: 14, height: 19 },
  { top: 36, left: 25, width: 25, height: 33 },
  { top: 66, left: 26, width: 17, height: 23 },
  { top: 8, left: 56, width: 17, height: 23 },
  { top: 60, left: 60, width: 20, height: 27 },
  { top: 28, left: 68, width: 16, height: 21 },
  { top: 56, left: 80, width: 15, height: 20 },
];
const TARGET_INDEX = 3;
const TILE_COUNT = SCATTER_LAYOUT.length;

const HOLD_MS = 900;
const DIVE_MS = 820;
const FADE_MS = 380;

type Props = {
  projects: Project[];
};

function buildTiles(projects: Project[]): Project[] {
  if (projects.length === 0) return [];
  const tiles: Project[] = [];
  for (let i = 0; i < TILE_COUNT; i++) tiles.push(projects[i % projects.length]);

  // The target tile must be the featured project, so the dive lands on
  // the exact photo PhotoRow is already showing underneath.
  const featured = projects[0];
  if (tiles[TARGET_INDEX].id !== featured.id) {
    const swapIndex = tiles.findIndex((p) => p.id === featured.id);
    const displaced = tiles[TARGET_INDEX];
    tiles[TARGET_INDEX] = featured;
    if (swapIndex !== -1) tiles[swapIndex] = displaced;
  }
  return tiles;
}

export default function PortfolioZoomHero({ projects }: Props) {
  const withImages = useMemo(
    () => projects.filter((p) => p.images && p.images.length > 0),
    [projects]
  );
  const tiles = useMemo(() => buildTiles(withImages), [withImages]);
  const featured = withImages[0];

  const [introVisible, setIntroVisible] = useState(false);
  // "settle" sits between "scatter" and "dive": it cancels the tiles'
  // entrance animation (which, held by fill-mode: forwards, would
  // otherwise permanently out-rank both the dive's inline transform and
  // the drift tiles' fade -- CSS animations beat transitions AND inline
  // styles for whatever property they're still holding) without yet
  // changing the transform/opacity those tiles land on. That has to be
  // its own committed, painted frame: cancelling the animation and
  // setting the new transform in the very same frame collapses into an
  // instant snap instead of a transition, because the transition has no
  // distinct "before" frame to interpolate from.
  const [phase, setPhase] = useState<"scatter" | "settle" | "dive" | "fade">("scatter");
  const [targetTransform, setTargetTransform] = useState("none");

  const rowRef = useRef<HTMLDivElement>(null);
  const targetTileRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<number[]>([]);

  useLayoutEffect(() => {
    if (tiles.length === 0) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (sessionStorage.getItem("trfox-intro-seen")) return;
    sessionStorage.setItem("trfox-intro-seen", "1");

    setIntroVisible(true);

    const toSettle = window.setTimeout(() => {
      setPhase("settle");

      // Double rAF: the first callback runs before the *next* paint (the
      // settle frame may not have been committed yet), the second is
      // guaranteed to run after it -- only then is there a real painted
      // "before" frame for the dive's transition to start from.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          // FLIP: measure the target tile where it actually is, and the
          // live PhotoRow's active panel where it actually sits, right
          // before the transition starts -- then compute the exact
          // translate+scale that carries one onto the other.
          const tileEl = targetTileRef.current;
          const destEl = rowRef.current?.querySelector<HTMLElement>(
            '.photo-row-panel[aria-current="true"]'
          );
          if (tileEl && destEl) {
            const src = tileEl.getBoundingClientRect();
            const dest = destEl.getBoundingClientRect();
            const dx = dest.left + dest.width / 2 - (src.left + src.width / 2);
            const dy = dest.top + dest.height / 2 - (src.top + src.height / 2);
            const scaleX = dest.width / src.width;
            const scaleY = dest.height / src.height;
            setTargetTransform(
              `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`
            );
          }
          setPhase("dive");

          // Scheduled from here, not from mount: the settle step above
          // takes a couple of (variable-length) animation frames, and
          // the dive's own transition duration has to be measured from
          // the frame it actually started interpolating from, or it gets
          // cut short by exactly however long that settle took.
          const toFade = window.setTimeout(() => setPhase("fade"), DIVE_MS);
          const toGone = window.setTimeout(
            () => setIntroVisible(false),
            DIVE_MS + FADE_MS
          );
          timersRef.current.push(toFade, toGone);
        });
      });
    }, HOLD_MS);

    timersRef.current = [toSettle];
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
    };
    // Runs once: tiles is derived from the projects prop, which never
    // changes identity meaningfully after the first render of this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles.length]);

  return (
    <div id="hero" data-cinematic="true" className="zoom-hero -mt-20">
      <div className="zoom-hero-stage">
        <div className="zoom-hero-reveal">
          <div className="mx-auto max-w-sm text-center md:max-w-md">
            <Image
              src="/text-logo-white.png"
              alt="TRFox Contracting"
              width={248}
              height={145}
              priority
              className="mx-auto h-auto w-40 md:w-48"
            />
            <p className="mt-3 font-display text-xs font-medium uppercase tracking-[0.18em] opacity-70">
              General contracting
            </p>
          </div>

          <div className="mt-10 h-[56vh] max-h-[560px] min-h-[280px] md:mt-14">
            {featured ? (
              <PhotoRow
                ref={rowRef}
                address={featured.address}
                images={featured.images!}
                index={0}
                onIndexChange={() => {}}
                theme="dark"
              />
            ) : (
              <p className="mx-auto max-w-[36ch] text-center text-sm opacity-70">
                Project photos go here once they&rsquo;re added in the admin.
              </p>
            )}
          </div>

          <div className="mt-12 text-center">
            <Link href="/projects" className="hero-link-underline font-display text-sm">
              All projects
            </Link>
          </div>
        </div>

        {introVisible && (
          <button
            type="button"
            onClick={() => setIntroVisible(false)}
            aria-label="Skip intro"
            className={`zoom-intro zoom-intro--${phase}`}
          >
            <div className="zoom-mosaic">
              {tiles.map((project, i) => {
                const spot = SCATTER_LAYOUT[i];
                const isTarget = i === TARGET_INDEX;
                // Parallax drift: tiles continue outward along the same
                // line from the stage's centre through their own
                // scattered position -- the farther out a tile already
                // sits, the farther (and faster-reading) it drifts.
                const cx = spot.left + spot.width / 2;
                const cy = spot.top + spot.height / 2;
                const driftX = (cx - 50) * 1.7;
                const driftY = (cy - 50) * 1.7;

                return (
                  <div
                    key={`${project.id}-${i}`}
                    ref={isTarget ? targetTileRef : undefined}
                    className={`zoom-tile ${isTarget ? "zoom-tile-target" : "zoom-tile-drift"}`}
                    style={{
                      top: `${spot.top}%`,
                      left: `${spot.left}%`,
                      width: `${spot.width}%`,
                      height: `${spot.height}%`,
                      ["--i" as string]: String(i),
                      ["--dx" as string]: `${driftX}vw`,
                      ["--dy" as string]: `${driftY}vh`,
                      // Stays applied through "fade" too: dropping it
                      // back to `undefined` right as the overlay starts
                      // fading would snap the tile back to its scattered
                      // position for one frame before the fade hides it.
                      transform:
                        isTarget && (phase === "dive" || phase === "fade")
                          ? targetTransform
                          : undefined,
                    }}
                  >
                    <Image
                      src={project.images![0].url}
                      alt=""
                      fill
                      sizes="30vw"
                      priority={isTarget}
                      className="object-cover"
                    />
                  </div>
                );
              })}
            </div>
            <span className="zoom-loadbar" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
