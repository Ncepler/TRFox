"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import type { Project } from "@/data/projects";
import ProjectGallery from "@/components/ProjectGallery";

/* ------------------------------------------------------------------
   The "hotel slider": one project at a time, shown as a row of three
   of its photos with a title above and a "More info" button below,
   arrows on either side stepping to the next project. Copied from the
   "Hotel slider" section of the "7 portfolio sections that don't feel
   like AI slop" reference video. "More info" opens the same photo-row
   viewer ProjectGallery already provides, via the same hidden-button
   trick ProjectFrame uses, so nothing about that viewer has to change.
   ------------------------------------------------------------------ */

type HotelSliderProps = {
  projects: Project[];
  /** "dark" is for sitting directly on the hero's near-black stage. */
  theme?: "light" | "dark";
};

export default function HotelSlider({ projects, theme = "light" }: HotelSliderProps) {
  const [index, setIndex] = useState(0);
  const galleryWrapRef = useRef<HTMLDivElement>(null);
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

  const step = (delta: number) => {
    setIndex((i) => (i + delta + projects.length) % projects.length);
  };

  const openGallery = () => {
    galleryWrapRef.current?.querySelector<HTMLButtonElement>("button")?.click();
  };

  const softColor = dark ? "rgba(242,239,233,0.7)" : "var(--color-ink-soft)";
  const inkColor = dark ? "var(--hero-ink)" : "var(--color-ink)";
  const arrowClass = dark
    ? "border-[rgba(242,239,233,0.3)] bg-black/30 text-[var(--hero-ink)] hover:bg-black/45"
    : "border-line bg-canvas text-ink hover:bg-canvas-deep";
  const infoButtonClass = dark
    ? "border-[rgba(242,239,233,0.4)] text-[var(--hero-ink)] hover:bg-[rgba(242,239,233,0.1)]"
    : "border-line text-ink hover:bg-canvas-deep";

  return (
    <div className="relative" style={{ color: inkColor }}>
      {projects.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous project"
            onClick={() => step(-1)}
            className={`tap-target absolute left-0 top-[42%] z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border transition-transform duration-150 hover:scale-105 active:scale-95 md:-left-4 ${arrowClass}`}
          >
            <svg width="9" height="16" viewBox="0 0 9 16" fill="none" aria-hidden="true">
              <path d="M8 1L1 8l7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Next project"
            onClick={() => step(1)}
            className={`tap-target absolute right-0 top-[42%] z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border transition-transform duration-150 hover:scale-105 active:scale-95 md:-right-4 ${arrowClass}`}
          >
            <svg width="9" height="16" viewBox="0 0 9 16" fill="none" aria-hidden="true">
              <path d="M1 1l7 7-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </>
      )}

      <div key={project.id} className="hotel-slide mx-auto max-w-2xl px-10 text-center md:px-14">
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
          <div className="mt-8 flex items-end justify-center gap-3 md:gap-4">
            {tiles.map((img, i) => (
              <div
                key={img.url + i}
                className={`relative overflow-hidden rounded-xl ${
                  i === 1
                    ? "aspect-[4/3] w-[48%] md:w-[42%]"
                    : "hidden aspect-[4/3] w-[26%] opacity-80 sm:block md:w-[29%]"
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
          </div>
        )}

        {project.scope && (
          <p className="mx-auto mt-6 max-w-[46ch] text-base" style={{ color: softColor }}>
            {project.scope}
          </p>
        )}

        <div className="mt-6">
          <button
            type="button"
            onClick={openGallery}
            disabled={photos.length === 0}
            className={`tap-target inline-flex items-center justify-center rounded-full border px-5 py-2.5 font-display text-sm transition-transform duration-150 hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100 ${infoButtonClass}`}
          >
            More info
          </button>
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
