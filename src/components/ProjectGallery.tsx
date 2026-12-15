"use client";

import { useState } from "react";
import type { ProjectImage } from "@/data/projects";
import { secondaryButtonClass } from "@/lib/buttonStyles";
import PhotoRowDialog from "@/components/PhotoRow";

type ProjectGalleryProps = {
  address: string;
  images: ProjectImage[];
};

// "View project" button plus the photo-row viewer it opens. ProjectFrame
// forwards clicks on its framed photo to the first button in its subtree,
// so this button must stay the first one rendered here.
export default function ProjectGallery({ address, images }: ProjectGalleryProps) {
  const [open, setOpen] = useState(false);
  if (images.length === 0) return null;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${secondaryButtonClass} mt-3`}>
        View project
      </button>
      <PhotoRowDialog open={open} onClose={() => setOpen(false)} address={address} images={images} />
    </>
  );
}
