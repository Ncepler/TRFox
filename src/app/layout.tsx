import type { Metadata } from "next";
import { Schibsted_Grotesk, Newsreader, Archivo } from "next/font/google";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import BackgroundTexture from "@/components/BackgroundTexture";
import { CANVAS_HEX } from "@/lib/theme";
import "./globals.css";
import "@/components/menu/menu.css";

const schibstedGrotesk = Schibsted_Grotesk({
  variable: "--font-schibsted-grotesk",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  weight: ["300", "400"],
});

// Scoped to the cinematic hero's opening screen only (see .nav-cinematic,
// .band-head, .band-sub, .brand-kicker, .hero-btn in globals.css) -- a
// sturdier grotesque than the site's own display font, closer to the
// logo's blocky lettering and to a contractor's stenciled signage.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  title: "T.R. Fox Contracting",
  description:
    "Full-service general contracting and construction management for high-end residential interiors in Manhattan.",
};

export const viewport = {
  themeColor: CANVAS_HEX,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // On <html>, not <body>: globals.css reads these variables at :root.
    <html
      lang="en"
      className={`${schibstedGrotesk.variable} ${newsreader.variable} ${archivo.variable}`}
    >
      <body className="font-body antialiased">
        <BackgroundTexture />
        <Nav />
        {/* What the menu covers. The menu itself must stay outside it. */}
        <div id="site">
          <main id="main" tabIndex={-1} className="pt-20">
            {children}
          </main>
          <Footer />
        </div>
      </body>
    </html>
  );
}
