import type { Metadata } from "next";
import Link from "next/link";
import BoardPanel from "@/components/BoardPanel";
// The scroll-scrubbed Higgsfield video hero -- still fully intact below,
// just not the one in use. To bring it back: swap this import and the
// <PortfolioZoomHero /> call below for `import ScrubHero from
// "@/components/ScrubHero";` and `<ScrubHero />`.
import PortfolioZoomHero from "@/components/PortfolioZoomHero";
import HotelSlider from "@/components/HotelSlider";
import { press } from "@/data/press";
import { phone, phoneHref, email, emailHref, foundingYear } from "@/data/firm";
import { secondaryButtonClass } from "@/lib/buttonStyles";
import { readProjects } from "@/lib/blob";
import { probeImageSize } from "@/lib/imageSize";
import type { Project } from "@/data/projects";

export const dynamic = "force-dynamic";

const siteUrl = "https://trfoxcontracting.com";

export const metadata: Metadata = {
  title: "T.R. Fox Contracting",
  description:
    "Full-service general contracting and construction management for high-end residential interiors in Manhattan.",
  openGraph: {
    title: "T.R. Fox Contracting",
    description:
      "Full-service general contracting and construction management for high-end residential interiors in Manhattan.",
    url: siteUrl,
    type: "website",
  },
};

const localBusinessJsonLd = {
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  name: "T.R. Fox Contracting",
  telephone: phone,
  email,
  areaServed: "New York, NY",
  foundingDate: String(foundingYear),
  url: siteUrl,
};

const selectedIds = [
  "lincoln-square",
  "union-square-west",
  "midtown",
  "central-park-west",
  "garment-district",
  "67th-street",
];

// The hero dives into one photo until it fills the screen, so that photo
// has to be the one that survives being shown that big. Most uploads are
// only ~1200px wide; a small portrait shot stretched across a landscape
// screen is what made the hero look blurry. Score every photo by how much
// of a 1440x900 screen it can cover at its own resolution, and lead the
// hero with the best one (and its project).
async function orderForHero(projects: Project[]): Promise<Project[]> {
  const candidates = projects.flatMap((p) => (p.images ?? []).map((img) => ({ p, img })));
  if (candidates.length === 0) return projects;
  const sizes = await Promise.all(candidates.map((c) => probeImageSize(c.img.url)));
  let best = -1;
  let bestScore = 0;
  sizes.forEach((s, i) => {
    if (!s) return;
    const score = Math.min(s.width / 1440, s.height / 900);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  if (best < 0) return projects;
  const { p, img } = candidates[best];
  const lead: Project = { ...p, images: [img, ...(p.images ?? []).filter((x) => x !== img)] };
  return [lead, ...projects.filter((x) => x !== p)];
}

export default async function Home() {
  // Pulled from Blob storage, same as the /projects page, so any hero
  // photos added in the admin show up here too. The static data/projects.ts
  // array never carries images.
  const projects = await readProjects();
  const heroProjects = await orderForHero(projects);
  const selectedWork = selectedIds
    .map((id) => projects.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd) }}
      />
      {/* The portfolio-zoom hero opens the page. It carries id="hero", so
          the nav reads it as the section to stay transparent over. */}
      <PortfolioZoomHero projects={heroProjects} />

      {/* Step into our work */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-5xl px-6 py-16 md:px-10 md:py-24">
          <h2 className="font-display text-2xl font-medium tracking-[-0.03em] md:text-3xl">
            Step into our work
          </h2>
          <div className="mt-12">
            <BoardPanel />
          </div>
        </div>
      </section>

      {/* How the work runs */}
      <section className="border-t border-line bg-canvas-deep">
        <div className="mx-auto grid max-w-5xl gap-8 px-6 py-16 md:grid-cols-[1fr_2fr] md:px-10 md:py-24">
          <h2 className="font-display text-2xl font-medium tracking-[-0.03em] md:text-3xl">
            How the work runs
          </h2>
          <div className="max-w-[62ch] space-y-6 text-lg">
            <p>
              We want to be in the room before the drawings are final. Preconstruction is where a
              project&rsquo;s budget and its schedule get decided, and showing up after those are
              set means managing consequences instead of choices.
            </p>
            <p>
              Todd Fox runs the site himself, day to day, with a small crew and a subcontractor
              network we&rsquo;ve worked with for years. Weekly meetings, daily calls, one person
              who has the whole project in his head.
            </p>
            <p>
              When a project is finished we don&rsquo;t disappear. Doors move, finishes settle,
              buildings shift. We come back.
            </p>
          </div>
        </div>
      </section>

      {/* Selected work */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-5xl px-6 py-16 md:px-10 md:py-24">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="font-display text-2xl font-medium tracking-[-0.03em] md:text-3xl">
                Selected work
              </h2>
              <p className="mt-3 max-w-[48ch] text-ink-soft">
                Twenty-three years of interiors, most of them within a few blocks of each other.
              </p>
            </div>
            <Link href="/projects" className={secondaryButtonClass}>
              All projects
            </Link>
          </div>

          {/* Full-bleed: the slider's track runs edge to edge, past the
              text column above it. */}
          <div className="mx-[calc(50%-50vw)] mt-12 w-screen overflow-x-clip">
            {selectedWork.length > 0 ? (
              <HotelSlider projects={selectedWork} />
            ) : null}
          </div>
        </div>
      </section>

      {/* Published */}
      <section className="border-t border-line bg-canvas-deep">
        <div className="mx-auto max-w-5xl px-6 py-16 md:px-10 md:py-24">
          <h2 className="font-display text-2xl font-medium tracking-[-0.03em] md:text-3xl">
            Published
          </h2>
          <ul className="mt-8 divide-y divide-line border-t border-line">
            {press.map((entry) => (
              <li key={entry.publication} className="flex flex-col gap-1 py-5 md:flex-row md:items-baseline md:justify-between">
                <span className="font-display text-base font-medium">{entry.publication}</span>
                <span className="text-ink-soft md:text-right">
                  {entry.date ? `${entry.date}. ` : ""}
                  {entry.citation}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Closing */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-5xl px-6 py-16 md:px-10 md:py-24">
          <h2 className="max-w-[20ch] font-display text-2xl font-medium tracking-[-0.03em] md:text-3xl">
            Get in touch
          </h2>
          <p className="mt-6 max-w-[48ch] text-lg text-ink-soft">
            If you&rsquo;re an architect or a designer with something coming together, or a
            homeowner whose designer sent you here, reach out directly. We&rsquo;re glad to talk
            through what you have in mind before anything is set in stone.
          </p>
          <div className="mt-8 flex flex-col gap-2 font-display text-lg">
            <a href={phoneHref} className="tap-target" style={{ color: "var(--color-accent)" }}>
              {phone}
            </a>
            <a href={emailHref} className="tap-target" style={{ color: "var(--color-accent)" }}>
              {email}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
