import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "AB Gestão",
  description: "Gestão financeira por contratos — AB Manutenções e Reformas",
  icons: {
    icon: [
      { url: "/marca/icone-32.png", sizes: "32x32", type: "image/png" },
      { url: "/marca/icone-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/marca/icone-180.png",
  },
  appleWebApp: { capable: true, title: "AB Gestão" },
};

export const viewport: Viewport = {
  themeColor: "#eef2f7",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
