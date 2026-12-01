"use client";

import dynamic from "next/dynamic";

// Câmera, MediaPipe e WebGL só existem no navegador: nada disso roda no servidor.
const CenaPC = dynamic(() => import("./CenaPC"), {
  ssr: false,
  loading: () => <p style={{ padding: 32 }}>Carregando a cena 3D…</p>,
});

export default function AppPC() {
  return <CenaPC />;
}
