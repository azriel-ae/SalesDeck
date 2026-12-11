import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // SalesDeck talks to Drivebase server-to-server only (API routes below
  // src/app/api proxy with a shared token), so nothing needs rewriting.
};

export default nextConfig;
