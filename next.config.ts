import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // 90 for the full-bleed photos (hero landing, expanded photo row),
    // where 75's compression is visible on a large screen.
    qualities: [75, 90],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },
};

export default nextConfig;
