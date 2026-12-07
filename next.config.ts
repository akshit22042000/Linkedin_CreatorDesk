import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "exceljs", "pdf-lib", "@pdf-lib/fontkit"],
  // PDF fonts are read from disk at runtime; make sure they ship with server bundles.
  outputFileTracingIncludes: { "/**": ["./assets/fonts/**"] },
  experimental: { serverActions: { bodySizeLimit: "15mb" } },
};
export default nextConfig;
