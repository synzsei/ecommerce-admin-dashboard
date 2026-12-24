import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com" }],
  },
  experimental: {
    // Above what operations accept for an image, so that they get to say that one is too large.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
};

export default nextConfig;
