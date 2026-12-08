import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // PGlite (base local) trae su propio WASM: que no lo empaquete el bundler
  serverExternalPackages: ["@electric-sql/pglite"],
  experimental: {
    // los resúmenes en PDF pueden pasar el 1 MB por defecto
    serverActions: { bodySizeLimit: "10mb" },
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
