import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Slides da apresentação: página estática em public/apresentacao/.
  redirects() {
    return [{ source: "/apresentacao", destination: "/apresentacao/index.html", permanent: false }];
  },
};

export default nextConfig;
