"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Project } from "@/data/projects";
import HotelSlider from "@/components/HotelSlider";

/* ------------------------------------------------------------------
   The new opening of the site, in place of the scroll-scrubbed
   Higgsfield video (still at src/components/ScrubHero.tsx, untouched --
   swap the import back in src/app/page.tsx to bring it back).

   Copied from the "Portfolio zoom" preloader in the "7 preloaders that
   don't feel like AI slop" reference video: a grid of project photos
   holds for a moment, then the whole grid zooms into the centre tile,
   which is the same project the hotel slider underneath opens on --
   so when the overlay fades the zoomed photo and the live photo are
   already the same image, and the cut reads as continuous rather than
   a hard swap.

   The real hero (the hotel slider) is always in the DOM; the zoom is a
   one-time overlay sitting on top of it that un-mounts once it's done,
   same instinct as the rest of this codebase's scroll work: never gate
   real content behind an animation that might not finish.
   ------------------------------------------------------------------ */

const GRID_SIZE = 9;
const CENTER_INDEX = 4; // 3x3 grid, row-major: index 4 is the middle cell

const HOLD_MS = 850;
const ZOOM_MS = 760;
const FADE_MS = 360;

type Props = {
  projects: Project[];
};

function buildGridTiles(projects: Project[]): Project[] {
  if (projects.length === 0) return [];
  const tiles: Project[] = [];
  for (let i = 0; i < GRID_SIZE; i++) tiles.push(projects[i % projects.length]);

  // The centre tile must be the featured project (index 0), so the zoom
  // lands on the exact photo the slider underneath is already showing.
  const featured = projects[0];
  if (tiles[CENTER_INDEX].id !== featured.id) {
    const swapIndex = tiles.findIndex((p) => p.id === featured.id);
    const displaced = tiles[CENTER_INDEX];
    tiles[CENTER_INDEX] = featured;
    if (swapIndex !== -1) tiles[swapIndex] = displaced;
  }
  return tiles;
}

export default function PortfolioZoomHero({ projects }: Props) {
  const withImages = useMemo(
    () => projects.filter((p) => p.images && p.images.length > 0),
    [projects]
  );
  const gridTiles = useMemo(() => buildGridTiles(withImages), [withImages]);

  const [introVisible, setIntroVisible] = useState(false);
  const [phase, setPhase] = useState<"grid" | "zoom">("grid");

  useEffect(() => {
    if (gridTiles.length === 0) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (sessionStorage.getItem("trfox-intro-seen")) return;
    sessionStorage.setItem("trfox-intro-seen", "1");

    setIntroVisible(true);
    const toZoom = window.setTimeout(() => setPhase("zoom"), HOLD_MS);
    const toGone = window.setTimeout(() => setIntroVisible(false), HOLD_MS + ZOOM_MS + FADE_MS);
    return () => {
      window.clearTimeout(toZoom);
      window.clearTimeout(toGone);
    };
    // Runs once: gridTiles is derived from the projects prop, which never
    // changes identity meaningfully after the first render of this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridTiles.length]);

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

          <div className="mt-10 md:mt-14">
            {withImages.length > 0 ? (
              <HotelSlider projects={withImages} theme="dark" />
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
            className={`zoom-intro ${phase === "zoom" ? "is-zoom" : ""}`}
          >
            <div className="zoom-grid">
              {gridTiles.map((project, i) => (
                <div
                  key={`${project.id}-${i}`}
                  className={`zoom-tile ${i === CENTER_INDEX ? "zoom-tile-target" : ""}`}
                  style={{ ["--i" as string]: String(i) }}
                >
                  <Image
                    src={project.images![0].url}
                    alt=""
                    fill
                    sizes="33vw"
                    priority={i === CENTER_INDEX}
                    className="object-cover"
                  />
                </div>
              ))}
            </div>
          </button>
        )}
      </div>
    </div>
  );
}
