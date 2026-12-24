"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { serifDrawer } from "@/components/menu/serif-drawer.js";
import { phone, phoneHref, email, emailHref } from "@/data/firm";

const links = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

type Menu = { el: HTMLElement; destroy: () => void };

// Runs before paint so the header never shows a frame in the wrong state.
// React warns if useLayoutEffect is called during SSR, so fall back to
// useEffect on the server, where a layout effect would be a no-op anyway.
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export default function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const mountRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<Menu | null>(null);
  // Only the home page has a hero to sit over, and it's always at the very
  // top of that page, so we know the correct state before the
  // IntersectionObserver below ever runs. Seeding it here (rather than
  // starting false and waiting for the observer's first callback) means the
  // server-rendered HTML itself already has the mobile logo hidden, instead
  // of it flashing visible for a moment on every load. This initializer only
  // runs on first mount though; the layout effect below is what keeps it
  // right across client-side navigation, since Nav lives in the layout and
  // never remounts.
  const [overHero, setOverHero] = useState(pathname === "/");
  // A hero that is live footage rather than a bright photo needs the
  // opposite treatment from this nav's default: the ink logo and links
  // vanish against dark ceiling joists in the opening frames. The hero
  // itself declares what it is, so nothing here is hardcoded per page.
  const [cinematicHero, setCinematicHero] = useState(false);

  useIsomorphicLayoutEffect(() => {
    const hero = document.getElementById("hero");
    if (!hero) {
      setOverHero(false);
      setCinematicHero(false);
      return;
    }
    setCinematicHero(hero.dataset.cinematic === "true");

    // Measure the hero directly, before paint. Navigating back to the home
    // page does not remount Nav, so the useState initializer above does not
    // re-run and overHero is still stale-false from the previous route. The
    // observer can't rescue it either, because its one synchronous first
    // callback is deliberately skipped below, which left the header solid and
    // the mobile logo sitting on the hero headline until the next scroll.
    const rect = hero.getBoundingClientRect();
    setOverHero(rect.bottom > 0 && rect.top < window.innerHeight);

    // The observer's own first callback fires synchronously on observe(),
    // reporting intersection at that exact instant. On some mobile browsers
    // the address bar is still collapsing/expanding at that point, so the
    // viewport used for that first measurement can be momentarily wrong,
    // flipping overHero to false right after load even though we already
    // know (from pathname, seeded above) that we start over the hero. Skip
    // that first, redundant callback and only act on real changes from here.
    let skippedFirstCallback = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!skippedFirstCallback) {
          skippedFirstCallback = true;
          return;
        }
        // Belt and suspenders: never let a not-intersecting reading reveal
        // the logo while we're still genuinely near the top of the page.
        // Only a real scroll away from the hero should do that.
        setOverHero(entry.isIntersecting || window.scrollY < 50);
      },
      { threshold: 0 }
    );

    observer.observe(hero);
    return () => observer.disconnect();
  }, [pathname]);

  // The drawer builds its own button and panel inside mountRef. Built once:
  // Nav never remounts, and rebuilding on navigation would cut off the
  // closing animation.
  useEffect(() => {
    const menu = serifDrawer({
      page: document.getElementById("site"),
      mount: mountRef.current,
      links,
      small: [
        { label: phone, href: phoneHref },
        { label: email, href: emailHref },
      ],
      legal: [{ label: "Privacy", href: "/privacy" }],
      onToggle: (next: boolean) => {
        setOpen(next);
        if (next) links.forEach((link) => router.prefetch(link.href));
      },
      onNavigate: (href: string, event: MouseEvent) => {
        // Phone and email links keep their default behaviour.
        if (!href.startsWith("/")) return;
        event.preventDefault();
        router.push(href);
      },
    }) as Menu;
    menuRef.current = menu;
    return () => {
      menu.destroy();
      menuRef.current = null;
    };
  }, [router]);

  useEffect(() => {
    menuRef.current?.el.querySelectorAll("a").forEach((a) => {
      if (a.getAttribute("href") === pathname) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }, [pathname]);

  const light = overHero && cinematicHero;

  return (
    <>
      <a
        href="#main"
        inert={open}
        className="fixed left-2 top-2 -translate-y-20 focus:translate-y-0 z-[70] bg-canvas px-4 py-2 font-display text-sm transition-transform"
      >
        Skip to content
      </a>

      <div ref={mountRef} data-menu-tone={light ? "light" : "dark"} />

      <header
        inert={open}
        className={`fixed inset-x-0 top-0 z-50 h-20 transition-colors duration-200 ${
          overHero
            ? "border-b border-transparent bg-transparent"
            : "border-b border-line bg-canvas"
        } ${light ? "nav-cinematic" : ""}`}
      >
        {/* On mobile, hidden while over the hero: at that width it sits on
            top of the photos, so it waits until the header goes solid. */}
        <Link
          href="/"
          className={`tap-target absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${
            overHero ? "hidden md:block" : "block"
          }`}
        >
          <Image
            src={light ? "/text-logo-white.png" : "/text-logo.png"}
            alt="T.R. Fox Contracting"
            width={140}
            height={32}
            priority
          />
        </Link>
      </header>
    </>
  );
}
