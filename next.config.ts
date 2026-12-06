import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "exceljs", "pdf-lib"],
  experimental: { serverActions: { bodySizeLimit: "15mb" } },
};
export default nextConfig;
