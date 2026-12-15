"use client";

import Image from "next/image";
import { forwardRef } from "react";
import type { ProjectImage } from "@/data/projects";

/* ------------------------------------------------------------------
   The "photo row": a horizontal accordion of one project's photos.
   One panel is expanded (most of the row's width, title overlaid);
   the rest are compressed into thin vertical slivers sharing the same
   row. Clicking a sliver promotes it -- the whole row re-flows, each
   panel's width transitioning on `flex-grow`, with each photo panning
   slightly against its own panel as it resizes (the "little parallax
   effect" from the reference video, achieved with a scaled image whose
   translateX is keyed to how far that panel sits from the active one,
   so wider/narrower panels reveal more or less of a photo that is
   always slightly larger than its frame).

   Controlled rather than owning its own state: both PortfolioZoomHero
   (the resting hero, after the zoom lands here) and ProjectGallery (the
   fullscreen viewer opened from "More info") hold the active index
   themselves, since each wires its own keyboard/overlay behaviour
   around it.
   ------------------------------------------------------------------ */

type PhotoRowProps = {
  address: string;
  images: ProjectImage[];
  index: number;
  onIndexChange: (index: number) => void;
  /** "dark" sits directly on the hero/overlay's near-black stage. */
  theme?: "light" | "dark";
};

// Forwards its root ref so PortfolioZoomHero can measure the live, active
// panel's real DOMRect (via `[aria-current="true"]`) -- the FLIP dive needs
// the actual destination rect, not a guess at where the hero layout puts it.
const PhotoRow = forwardRef<HTMLDivElement, PhotoRowProps>(function PhotoRow(
  { address, images, index, onIndexChange, theme = "dark" },
  ref
) {
  if (images.length === 0) return null;
  const dark = theme === "dark";
  const current = images[Math.min(index, images.length - 1)];

  return (
    <div ref={ref} className="photo-row" role="group" aria-label={`Photos of ${address}`}>
      {images.map((photo, i) => {
        const active = i === index;
        const side = i < index ? -1 : i > index ? 1 : 0;
        return (
          <button
            key={photo.url + i}
            type="button"
            onClick={() => onIndexChange(i)}
            aria-label={active ? undefined : `Show photo ${i + 1} of ${images.length}`}
            aria-current={active}
            className="photo-row-panel"
            style={{ ["--grow" as string]: active ? "7" : "1" }}
          >
            <span
              className="photo-row-img"
              style={{ ["--side" as string]: String(side) }}
            >
              <Image
                src={photo.url}
                alt={photo.caption || `${address}, photo ${i + 1} of ${images.length}`}
                fill
                sizes="(min-width: 768px) 70vw, 90vw"
                priority={active}
                className="object-cover"
              />
            </span>

            {active && (
              <span className="photo-row-scrim" aria-hidden="true" />
            )}

            {active && (
              <span
                className="photo-row-caption"
                style={{ color: dark ? "var(--hero-ink)" : "var(--color-canvas)" }}
              >
                {current.caption || address}
              </span>
            )}
          </button>
        );
      })}

      {images.length > 1 && (
        <span
          className="photo-row-counter"
          style={{ color: dark ? "var(--hero-ink)" : "var(--color-canvas)" }}
        >
          {index + 1} &mdash; {images.length}
        </span>
      )}
    </div>
  );
});

export default PhotoRow;
