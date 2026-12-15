import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  // web/ imports the engine from ../src (see lib/engine.ts); trace from the repo
  // root so deploys with rootDirectory=web include those files.
  outputFileTracingRoot: path.join(__dirname, ".."),
  async redirects() {
    return [
      // The affiliate disclosure page was retired with the affiliate links;
      // keep indexed links working by sending them to the independence page.
      { source: "/disclosure", destination: "/about", permanent: true },
    ];
  },
};

export default nextConfig;
