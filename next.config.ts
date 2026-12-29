import type { NextConfig } from "next";
import withPWAInit from "next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  customWorkerDir: "worker",
  disable: process.env.NODE_ENV === "development",
  register: true,
  skipWaiting: true,
  publicExcludes: [
    "!noprecache/**/*",
    "templates/**/*",
    "*.svg",
    "images/README.md",
    "sw-push.js",
  ],
});

const nextConfig: NextConfig = {
  devIndicators: false,
};

export default withPWA(nextConfig);
