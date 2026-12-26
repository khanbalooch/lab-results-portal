import type { NextConfig } from "next";

const apiUrl = `http://127.0.0.1:${process.env.API_PORT ?? 4000}`;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // One origin for the browser, so the session cookie can be SameSite=Strict.
  rewrites: async () => [
    { source: "/api/:path*", destination: `${apiUrl}/api/:path*` },
  ],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    },
  ],
};

export default nextConfig;
