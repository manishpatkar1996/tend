import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "unpdf"],
  // PDF uploads go through a server action; Vercel's request limit is 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  // Migrations are read from disk at runtime when the app uses PGlite (local and CI).
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*"] },
  cacheComponents: true,
  partialPrefetching: true,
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
