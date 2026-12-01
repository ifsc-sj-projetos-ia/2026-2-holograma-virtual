"use client";

import dynamic from "next/dynamic";

// Câmera e MediaPipe só existem no navegador.
const Coleta = dynamic(() => import("./Coleta"), { ssr: false, loading: () => <p style={{ padding: 32 }}>Carregando…</p> });

export default function AppColeta() {
  return <Coleta />;
}
