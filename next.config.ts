import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfkit", "jsdom"],
  turbopack: { root: process.cwd() },
};

export default nextConfig;
