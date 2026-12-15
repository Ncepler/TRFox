"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import type { Project } from "@/data/projects";
import PhotoRowDialog from "@/components/PhotoRow";

/* ------------------------------------------------------------------
   The "hotel slider", rebuilt from the "7 portfolio sections" reference:
   one photo per project on a continuous track. The current project sits
   in the middle, taller and at full strength; its neighbours are shorter
   and faded. Moving to the next project slides the whole track while the
   incoming photo grows and the outgoing one shrinks, every photo drifting
   inside its own frame against the direction of travel (parallax). The
   old title slides out one way as the new one slides in from the other,
   then the description fades up. "More info" opens the photo row.
   ------------------------------------------------------------------ */

type HotelSliderProps = {
  projects: Project[];
};

function wrapRel(i: number, index: number, n: number) {
  let r = (i - index) % n;
  if (r > n / 2) r -= n;
  if (r < -n / 2) r += n;
  return r;
}

export default function HotelSlider({ projects }: HotelSliderProps) {
  const [state, setState] = useState({ index: 0, prev: -1, dir: 1 });
  const [viewerOpen, setViewerOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const n = projects.length;
  if (n === 0) return null;

  const { index, prev, dir } = state;
  const project = projects[index];
  const photos = project.images ?? [];

  const step = (delta: number) => {
    setState((s) => ({ index: (s.index + delta + n) % n, prev: s.index, dir: delta }));
  };
  const goTo = (i: number) => {
    if (i === index) return;
    const rel = wrapRel(i, index, n);
    setState({ index: i, prev: index, dir: rel > 0 ? 1 : -1 });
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

  return (
    <div className="hs text-ink">
      <div className="hs-titles text-center" style={{ ["--dir" as string]: dir }}>
        {prev >= 0 && prev !== index && (
          <div key={`out-${prev}-${index}`} className="hs-title is-out" aria-hidden="true">
            <TitleText project={projects[prev]} />
          </div>
        )}
        <div key={`in-${index}`} className={`hs-title ${prev >= 0 ? "is-in" : ""}`}>
          <TitleText project={project} />
        </div>
      </div>

      <div className="hs-stage mt-6 md:mt-8" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {projects.map((p, i) => {
          const rel = wrapRel(i, index, n);
          const prevRel = prev >= 0 ? wrapRel(i, prev, n) : rel;
          const jump = Math.abs(rel - prevRel) > 1;
          const far = Math.abs(rel) > 1;
          const img = p.images?.[0];
          const current = rel === 0;
          return (
            <button
              key={p.id}
              type="button"
              tabIndex={far ? -1 : 0}
              aria-hidden={far}
              aria-label={current ? `See photos of ${p.address}` : `Show ${p.address}`}
              onClick={() => (current ? photos.length > 0 && setViewerOpen(true) : goTo(i))}
              className={`hs-slide ${current ? "is-current" : ""} ${far ? "is-far" : ""} ${jump ? "is-jump" : ""}`}
              style={{ ["--rel" as string]: rel, cursor: current ? "zoom-in" : "pointer" }}
            >
              {img && (
                <div className="hs-slide-img">
                  <Image
                    src={img.url}
                    alt={img.caption || p.address}
                    fill
                    sizes="(min-width: 768px) 40vw, 80vw"
                    quality={90}
                    className="object-cover"
                  />
                </div>
              )}
            </button>
          );
        })}

        {n > 1 && (
          <>
            <button type="button" aria-label="Previous project" onClick={() => step(-1)} className="hs-prev tap-target">
              <svg width="9" height="16" viewBox="0 0 8 14" fill="none" aria-hidden="true">
                <path d="M7 1L1 7l6 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <button type="button" aria-label="Next project" onClick={() => step(1)} className="hs-next tap-target">
              <svg width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden="true">
                <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </>
        )}
      </div>

      <div key={`body-${index}`} className="hs-body mx-auto mt-6 max-w-[46ch] px-4 text-center md:mt-8">
        {project.scope && <p className="text-base text-ink-soft">{project.scope}</p>}
        <div className="mt-5 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setViewerOpen(true)}
            disabled={photos.length === 0}
            className="tap-target inline-flex items-center justify-center rounded-full border border-line px-5 py-2.5 font-display text-sm text-ink transition-transform duration-150 hover:scale-105 hover:bg-canvas-deep active:scale-95 disabled:opacity-40 disabled:hover:scale-100"
          >
            More info
          </button>
          <span className="font-display text-xs tabular-nums text-ink-soft">
            {String(index + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
          </span>
        </div>
      </div>

      <PhotoRowDialog
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
        address={project.address}
        images={photos}
      />
    </div>
  );
}

function TitleText({ project }: { project: Project }) {
  return (
    <>
      {project.area && (
        <p className="font-display text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-ink-soft">
          {project.area}
        </p>
      )}
      <h3 className="mt-2 font-display text-2xl font-medium tracking-[-0.03em] md:text-3xl">{project.address}</h3>
    </>
  );
}
