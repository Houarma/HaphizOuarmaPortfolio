import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // firebase-admin is a Node library with optional native deps; requiring it at
  // runtime instead of bundling it keeps the build off OpenTelemetry.
  serverExternalPackages: ["firebase-admin"],

  // The newsletter's images and fonts are loaded by email clients, from no
  // origin of ours: fonts need CORS, and none of these files ever changes name.
  async headers() {
    return [
      {
        source: "/email/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
    ];
  },
};

export default nextConfig;
