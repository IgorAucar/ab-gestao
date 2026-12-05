import type { MetadataRoute } from "next";

// Permite "adicionar à tela inicial" no celular, como um aplicativo.
// Trocar o ícone pelo logotipo da AB quando o cliente enviar.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AB Gestão por Contratos",
    short_name: "AB Gestão",
    start_url: "/",
    display: "standalone",
    background_color: "#eff6ff",
    theme_color: "#1e3a8a",
    lang: "pt-BR",
    icons: [{ src: "/icone.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
