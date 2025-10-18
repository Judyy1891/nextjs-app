import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactStrictMode: true,
  images: {
    remotePatterns: [
        {
            protocol: "https",
            hostname: "img4.luminarypodcasts.com"
        },
        {
            protocol: "https",
            hostname: "img3.luminarypodcasts.com"
        },
        {
            protocol: "https",
            hostname: "img2.luminarypodcasts.com"
        },
        {
            protocol: "https",
            hostname: "img1.luminarypodcasts.com"
        },
    ]
  }
};

export default nextConfig;
