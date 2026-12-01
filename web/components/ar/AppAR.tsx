"use client";

import dynamic from "next/dynamic";

// WebXR, câmera e WebGL só existem no navegador.
const CenaAR = dynamic(
  async () => {
    // Desenvolvimento: `?emular=1` troca o WebXR por um celular emulado (lib/emularXR.ts).
    // Em produção este trecho some do build (NODE_ENV é substituído na compilação).
    if (process.env.NODE_ENV !== "production" && new URLSearchParams(location.search).has("emular")) {
      const { instalarEmulador } = await import("@/lib/emularXR");
      await instalarEmulador();
    }
    return import("./CenaAR");
  },
  { ssr: false, loading: () => <p style={{ padding: 32 }}>Carregando…</p> },
);

export default function AppAR() {
  return <CenaAR />;
}
