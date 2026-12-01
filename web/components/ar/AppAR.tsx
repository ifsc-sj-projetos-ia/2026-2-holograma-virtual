"use client";

import dynamic from "next/dynamic";

// WebXR, câmera e WebGL só existem no navegador.
const CenaAR = dynamic(() => import("./CenaAR"), {
  ssr: false,
  loading: () => <p style={{ padding: 32 }}>Carregando…</p>,
});

export default function AppAR() {
  return <CenaAR />;
}
