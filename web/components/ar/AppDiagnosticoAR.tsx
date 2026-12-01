"use client";

import dynamic from "next/dynamic";

// WebXR, câmera e WebGL só existem no navegador.
const TesteAR = dynamic(() => import("./TesteAR"), {
  ssr: false,
  loading: () => <p style={{ padding: 32 }}>Carregando…</p>,
});

export default function AppDiagnosticoAR() {
  return <TesteAR />;
}
