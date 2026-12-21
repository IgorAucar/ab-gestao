import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Na imagem Docker o build gera um servidor enxuto (.next/standalone).
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  // A raiz do projeto é esta pasta (evita o Next se confundir com outro
  // package-lock.json que exista numa pasta acima, como a pasta do usuário).
  outputFileTracingRoot: path.resolve(__dirname),
  experimental: {
    serverActions: {
      // Fotos do celular e PDFs de cotação passam do limite padrão de 1 MB.
      bodySizeLimit: "50mb",
    },
  },
};

export default nextConfig;
