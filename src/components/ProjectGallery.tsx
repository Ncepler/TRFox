"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ProjectImage } from "@/data/projects";
import { secondaryButtonClass } from "@/lib/buttonStyles";
import PhotoRow from "@/components/PhotoRow";

type ProjectGalleryProps = {
  address: string;
  images: ProjectImage[];
};

// The "photo row" viewer: a fullscreen dialog wrapped around the PhotoRow
// accordion -- one expanded panel plus the rest compressed to slivers in
// the same row, each panel's photo panning slightly as the row re-flows.
// This component owns the dialog chrome (close button, focus trap, Escape,
// swipe) and the controlled index; PhotoRow is purely the row itself.
export default function ProjectGallery({ address, images }: ProjectGalleryProps) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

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

          <div
            className="relative flex flex-1 items-center justify-center overflow-hidden px-3 pb-6 md:px-8"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            <PhotoRow address={address} images={photos} index={index} onIndexChange={setIndex} theme="dark" />
          </div>
          </div>,
          document.body
        )}
    </>
  );
}
