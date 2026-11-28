import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  cacheComponents: true,
  partialPrefetching: true,
  // Production: the API is served through this origin (same-site refresh cookie, no CORS).
  // API_ORIGIN = the API deployment, e.g. https://nexxus-office-api.vercel.app
  async rewrites() {
    const origin = process.env.API_ORIGIN?.replace(/\/$/, "");
    return origin ? [{ source: "/api/v1/:path*", destination: `${origin}/api/v1/:path*` }] : [];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
