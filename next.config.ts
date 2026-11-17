import type { NextConfig } from "next";

/**
 * The FastAPI backend is served from the same origin under /api/v1:
 * - On Vercel, `vercel.json` rewrites /api/v1/* to the Python function in api/index.py.
 * - In `next dev`, the rewrite below forwards /api/v1/* to a local uvicorn (npm run dev:api).
 */
const LOCAL_API_ORIGIN = process.env.LOCAL_API_ORIGIN ?? "http://127.0.0.1:8000";
const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: process.cwd() },
  async rewrites() {
    if (!isDev) return [];
    return { beforeFiles: [{ source: "/api/v1/:path*", destination: `${LOCAL_API_ORIGIN}/api/v1/:path*` }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }, {
      // Versioned Python runtime: never changes at this path, so browsers keep it for a year.
      source: "/pyodide/0.27.7/:file*",
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    }];
  },
};

export default nextConfig;
