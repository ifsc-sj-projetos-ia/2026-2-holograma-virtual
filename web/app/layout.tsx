import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";

// Mesma tipografia do portfólio do autor: títulos em Geist Mono, texto em Inter.
const mono = Geist_Mono({ subsets: ["latin"], variable: "--fonte-mono", display: "swap" });
const texto = Inter({ subsets: ["latin"], variable: "--fonte-texto", display: "swap" });

export const metadata: Metadata = {
  title: "Holograma Virtual",
  description: "Objetos 3D que você segura com as próprias mãos: realidade aumentada ou virtual no celular, ou webcam no computador.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#000000",
  viewportFit: "cover", // para as margens seguras (barra de notificações) valerem no celular
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${mono.variable} ${texto.variable}`}>
      <body>{children}</body>
    </html>
  );
}
