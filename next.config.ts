import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverActions: {
      // Fotos do celular e PDFs de cotação passam do limite padrão de 1 MB.
      bodySizeLimit: "50mb",
    },
  },
};

export default nextConfig;
