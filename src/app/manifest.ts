import type { MetadataRoute } from "next";

// Permite "adicionar à tela inicial" no celular, como um aplicativo.
// Ícones: capacete da logo da AB (public/marca), gerados a partir do original.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AB Gestão por Contratos",
    short_name: "AB Gestão",
    start_url: "/",
    display: "standalone",
    background_color: "#eef2f7",
    theme_color: "#0f2a5c",
    lang: "pt-BR",
    icons: [
      { src: "/marca/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/marca/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/marca/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
