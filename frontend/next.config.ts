import type { NextConfig } from "next";

// Read at build time, so on Vercel it must be set before deploying.
if (process.env.VERCEL && !process.env.BACKEND_URL) throw new Error("Set BACKEND_URL (your Render URL) in the Vercel project settings, then redeploy.");
const backend = (process.env.BACKEND_URL || "http://localhost:4000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  // Files, PDFs, exports, live updates and OAuth live in the backend. Proxying them keeps the login cookie on this domain.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
      { source: "/kit/:slug/pdf", destination: `${backend}/kit/:slug/pdf` },
    ];
  },
};
export default nextConfig;
