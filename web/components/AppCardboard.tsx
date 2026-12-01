"use client";

import dynamic from "next/dynamic";

// Câmera, giroscópio, MediaPipe e WebGL só existem no navegador.
const CenaCardboard = dynamic(() => import("./CenaCardboard"), {
  ssr: false,
  loading: () => <p style={{ padding: 32 }}>Carregando…</p>,
});

export default function AppCardboard() {
  return <CenaCardboard />;
}
