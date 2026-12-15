"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import type { Project } from "@/data/projects";
import ProjectGallery from "@/components/ProjectGallery";

/* ------------------------------------------------------------------
   The "hotel slider": one project at a time, shown as a row of three
   of its photos with a title above and a "More info" button below.
   Copied frame-by-frame from the "Hotel slider" section of the "7
   portfolio sections" reference video -- its caption calls out two
   specific details this now matches:

     "The images slightly change in height" -- HEIGHT_VARIANTS below
     rotates the row's own height per project, so switching projects
     visibly changes the frame's proportions rather than crossfading
     photos inside an identical box every time.

     A single circular control sitting INSIDE the image frame (not a
     pair of big circles floating outside both edges, which read as
     generic slider chrome rather than this specific design) -- so only
     one "next" button is rendered, bottom-right over the photos; the
     previous project is reachable by swipe or the small text arrow
     beside the counter.

   "More info" opens the same photo-row viewer ProjectGallery already
   provides, via the same hidden-button trick ProjectFrame uses, so
   nothing about that viewer has to change.
   ------------------------------------------------------------------ */

type HotelSliderProps = {
  projects: Project[];
  /** "dark" is for sitting directly on the hero's near-black stage. */
  theme?: "light" | "dark";
};

// Three row heights, rotated by project index so the frame's own
// proportions change on every transition, not just its contents.
const HEIGHT_VARIANTS = ["17.5rem", "21.5rem", "15rem"];

export default function HotelSlider({ projects, theme = "light" }: HotelSliderProps) {
  const [index, setIndex] = useState(0);
  const galleryWrapRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const dark = theme === "dark";

  if (projects.length === 0) return null;

  const project = projects[index];
  const photos = project.images ?? [];
  const tiles =
    photos.length >= 3
      ? [photos[0], photos[1], photos[2]]
      : photos.length > 0
        ? [photos[0], photos[Math.min(1, photos.length - 1)], photos[photos.length - 1]]
        : [];
  const rowHeight = HEIGHT_VARIANTS[index % HEIGHT_VARIANTS.length];

  const step = (delta: number) => {
    setIndex((i) => (i + delta + projects.length) % projects.length);
  };

  const openGallery = () => {
    galleryWrapRef.current?.querySelector<HTMLButtonElement>("button")?.click();
  };

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(delta) > 40) step(delta > 0 ? -1 : 1);
    touchStartX.current = null;
  };

  const softColor = dark ? "rgba(242,239,233,0.7)" : "var(--color-ink-soft)";
  const inkColor = dark ? "var(--hero-ink)" : "var(--color-ink)";
  const nextButtonClass = dark
    ? "border-[rgba(242,239,233,0.4)] bg-black/35 text-[var(--hero-ink)] hover:bg-black/55"
    : "border-canvas/60 bg-black/25 text-canvas hover:bg-black/40";
  const infoButtonClass = dark
    ? "border-[rgba(242,239,233,0.4)] text-[var(--hero-ink)] hover:bg-[rgba(242,239,233,0.1)]"
    : "border-line text-ink hover:bg-canvas-deep";

  return (
    <div style={{ color: inkColor }}>
      <div key={project.id} className="hotel-slide mx-auto max-w-2xl px-4 text-center md:px-8">
        <p
          className="font-display text-[0.6875rem] font-medium uppercase tracking-[0.14em]"
          style={{ color: softColor }}
        >
          {project.area}
        </p>
        <h3 className="mt-2 font-display text-2xl font-medium tracking-[-0.03em] md:text-3xl">
          {project.address}
        </h3>

        {tiles.length > 0 && (
          <div
            className="relative mt-8 flex items-stretch justify-center gap-3 transition-[height] duration-500 ease-out md:gap-4"
            style={{ height: rowHeight }}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            {tiles.map((img, i) => (
              <div
                key={img.url + i}
                className={`relative h-full overflow-hidden rounded-xl ${
                  i === 1 ? "w-[48%] md:w-[42%]" : "hidden w-[26%] opacity-80 sm:block md:w-[29%]"
                }`}
              >
                <Image
                  src={img.url}
                  alt={img.caption || project.address}
                  fill
                  sizes="(min-width: 768px) 32vw, 44vw"
                  className="object-cover"
                />
              </div>
            ))}

            {projects.length > 1 && (
              <button
                type="button"
                aria-label="Next project"
                onClick={() => step(1)}
                className={`tap-target absolute bottom-3 right-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-sm transition-transform duration-150 hover:scale-105 active:scale-95 md:bottom-4 md:right-4 ${nextButtonClass}`}
              >
                <svg width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden="true">
                  <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
          </div>
        )}

        {project.scope && (
          <p className="mx-auto mt-6 max-w-[46ch] text-base" style={{ color: softColor }}>
            {project.scope}
          </p>
        )}

        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={openGallery}
            disabled={photos.length === 0}
            className={`tap-target inline-flex items-center justify-center rounded-full border px-5 py-2.5 font-display text-sm transition-transform duration-150 hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100 ${infoButtonClass}`}
          >
            More info
          </button>

          {projects.length > 1 && (
            <button
              type="button"
              aria-label="Previous project"
              onClick={() => step(-1)}
              className="tap-target font-display text-sm opacity-60 transition-opacity duration-150 hover:opacity-100"
              style={{ color: inkColor }}
            >
              &larr; back
            </button>
          )}
        </div>
      </div>

      {/* sr-only, not `hidden`: `display:none` here would also hide the
          fixed-position dialog ProjectGallery renders as its child once
          open -- a display:none ancestor suppresses descendants no matter
          how they're positioned. sr-only only clips this wrapper itself. */}
      <div ref={galleryWrapRef} className="sr-only">
        <ProjectGallery address={project.address} images={photos} />
      </div>
    </div>
  );
}
