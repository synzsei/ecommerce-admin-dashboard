import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Sends titles along with the page to every browser, and not only to these bots. A title that came
  // after the rest would leave the page without one for a moment, whenever a change refreshes it.
  htmlLimitedBots: /./,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com" }],
  },
  experimental: {
    // Above what operations accept for an image, so that they get to say that one is too large.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
};

export default nextConfig;
