"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ProjectImage } from "@/data/projects";
import { secondaryButtonClass } from "@/lib/buttonStyles";

type ProjectGalleryProps = {
  address: string;
  images: ProjectImage[];
};

// The "photo row" viewer: one big image at a time, a caption resting over
// it, and a thumbnail filmstrip pinned to the bottom-right with a running
// counter -- the layout from the "7 portfolio sections" reference video,
// in place of the old centered tick-row pagination.
export default function ProjectGallery({ address, images }: ProjectGalleryProps) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const filmstripRef = useRef<HTMLDivElement>(null);

  const photos = images;

  const openGallery = () => {
    setIndex(0);
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const prev = () => setIndex((i) => (i - 1 + photos.length) % photos.length);
  const next = () => setIndex((i) => (i + 1) % photos.length);

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        return;
      }
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
      if (e.key === "Tab") {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusable = dialog.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = originalOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const strip = filmstripRef.current;
    const active = strip?.querySelector<HTMLElement>('[data-active="true"]');
    active?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [open, index]);

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(delta) > 40) {
      if (delta > 0) prev();
      else next();
    }
    touchStartX.current = null;
  };

  if (photos.length === 0) return null;

  const current = photos[index];

  return (
    <>
      <button ref={triggerRef} type="button" onClick={openGallery} className={`${secondaryButtonClass} mt-3`}>
        View project
      </button>

      {/* Portaled straight to document.body: this component sometimes sits
          inside a visually-hidden wrapper (HotelSlider forwards a click to
          an off-screen "trigger" copy of this component), and rendering the
          dialog in place there left it with a technically-correct
          full-viewport fixed rect that nonetheless painted underneath the
          real page content. Portaling sidesteps that ancestor entirely. */}
      {open &&
        createPortal(
          <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Photos of ${address}`}
          tabIndex={-1}
          className="gallery-scrim fixed inset-0 z-[100] flex flex-col outline-none"
          // Spec calls for rgba(25,23,20,0.96), but that value is nearly
          // identical to --ink, so the 4% transparency lets the page's own
          // text-shaped negative space bleed through as visible ghosting.
          // Fully opaque keeps the same near-black color and actually
          // achieves "the photo reads as the only thing in the room."
          style={{ backgroundColor: "rgb(25,23,20)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          {/* A dark-scrim variant of the same pill-button chrome the rest of
              the site now uses -- the light-mode border/hover tokens in
              buttonStyles read as invisible against this near-black
              background, so this one keeps the same shape and motion but
              spells its own colors in --color-canvas. */}
          <button
            type="button"
            onClick={close}
            className="tap-target absolute right-4 top-4 z-10 rounded-full border border-canvas/40 px-4 py-2 font-display text-sm transition-transform duration-150 hover:scale-105 active:scale-95"
            style={{ color: "var(--color-canvas)" }}
          >
            Close
          </button>

          <div className="relative flex flex-1 items-center justify-center overflow-hidden">
            {/* key={index} restarts the slide-in animation on every photo
                change, the "parallax" settle from the reference video. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={index}
              src={current.url}
              alt={current.caption || `${address}, photo ${index + 1} of ${photos.length}`}
              className="photo-row-image max-h-full max-w-full object-contain"
            />
            {current.caption && (
              <div
                className="pointer-events-none absolute inset-x-0 bottom-20 flex justify-center px-6 text-center font-display text-lg md:bottom-28"
                style={{ color: "var(--color-canvas)", textShadow: "0 2px 16px rgba(0,0,0,0.6)" }}
              >
                {current.caption}
              </div>
            )}
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={prev}
                  onTouchStart={onTouchStart}
                  onTouchEnd={onTouchEnd}
                  className="absolute inset-y-0 left-0 w-1/3 cursor-w-resize"
                />
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={next}
                  onTouchStart={onTouchStart}
                  onTouchEnd={onTouchEnd}
                  className="absolute inset-y-0 right-0 w-1/3 cursor-e-resize"
                />
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={prev}
                  className="tap-target absolute left-2 top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-canvas/40 bg-black/30 transition-transform duration-150 hover:scale-105 active:scale-95 md:left-4"
                  style={{ color: "var(--color-canvas)" }}
                >
                  <svg width="14" height="24" viewBox="0 0 14 24" fill="none" aria-hidden="true">
                    <path
                      d="M12 2L2 12l10 10"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={next}
                  className="tap-target absolute right-2 top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-canvas/40 bg-black/30 transition-transform duration-150 hover:scale-105 active:scale-95 md:right-4"
                  style={{ color: "var(--color-canvas)" }}
                >
                  <svg width="14" height="24" viewBox="0 0 14 24" fill="none" aria-hidden="true">
                    <path
                      d="M2 2l10 10L2 22"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </>
            )}
          </div>

          <div
            className="flex flex-col gap-3 px-6 pb-6 md:flex-row md:items-center md:justify-between"
            style={{ color: "var(--color-canvas)" }}
          >
            <span className="font-display text-sm">{address}</span>

            {photos.length > 1 && (
              <div className="flex items-center gap-3 md:justify-end">
                <span className="shrink-0 font-display text-xs tabular-nums opacity-70">
                  {index + 1} &mdash; {photos.length}
                </span>
                <div
                  ref={filmstripRef}
                  className="flex max-w-[min(60vw,420px)] gap-1.5 overflow-x-auto pb-1"
                >
                  {photos.map((photo, i) => (
                    <button
                      key={photo.url + i}
                      type="button"
                      data-active={i === index}
                      aria-label={`Go to photo ${i + 1} of ${photos.length}`}
                      aria-current={i === index}
                      onClick={() => setIndex(i)}
                      className="tap-target relative h-10 w-14 shrink-0 overflow-hidden rounded-sm border transition-opacity duration-150"
                      style={{
                        borderColor: i === index ? "var(--hero-accent, #C1502C)" : "transparent",
                        opacity: i === index ? 1 : 0.55,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo.url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          </div>,
          document.body
        )}
    </>
  );
}
