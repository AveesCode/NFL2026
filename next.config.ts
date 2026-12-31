import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local integration tests may use node-postgres against localhost; keep it out of
  // the server bundle so Vercel/Turbopack never tries to package native pg bits.
  serverExternalPackages: ["pg"],
};

export default nextConfig;
