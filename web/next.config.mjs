/**
 * API_ORIGIN is set only for the single-host deploy (deploy/Dockerfile), where the
 * Go API runs beside this app and the browser reaches it through the rewrites
 * below. Local dev leaves it unset and calls the API directly.
 */
const apiOrigin = process.env.API_ORIGIN?.replace(/\/$/, "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api/v1",
  },
  async rewrites() {
    if (!apiOrigin) return [];
    return [
      { source: "/api/v1/:path*", destination: `${apiOrigin}/api/v1/:path*` },
      { source: "/uploads/:path*", destination: `${apiOrigin}/uploads/:path*` },
      { source: "/health", destination: `${apiOrigin}/health` },
    ];
  },
};
export default nextConfig;
