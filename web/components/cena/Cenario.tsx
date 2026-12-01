"use client";

import { ContactShadows, Grid } from "@react-three/drei";

import { LIMITES_PADRAO } from "@/lib/fisica";

/**
 * "sala": fundo escuro com grade ciano (modo PC: a mão se destaca por contraste).
 * "ar": fundo transparente (modo Cardboard: a câmera aparece atrás) e grade discreta.
 */
export default function Cenario({ tipo }: { tipo: "sala" | "ar" }) {
  const chao = LIMITES_PADRAO.chao;
  return (
    <>
      {tipo === "sala" && (
        <>
          <color attach="background" args={["#0b1120"]} />
          <fog attach="fog" args={["#0b1120", 7, 18]} />
        </>
      )}
      <ambientLight intensity={tipo === "ar" ? 0.9 : 0.55} />
      <directionalLight position={[3, 6, 4]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
      <Grid
        position={[0, chao, 0]}
        args={[20, 20]}
        cellColor={tipo === "ar" ? "#38bdf8" : "#1e3a5f"}
        sectionColor="#38bdf8"
        sectionThickness={1.2}
        cellThickness={tipo === "ar" ? 0.4 : 0.6}
        fadeDistance={tipo === "ar" ? 8 : 16}
        infiniteGrid
      />
      <ContactShadows position={[0, chao + 0.01, 0]} opacity={0.7} scale={10} blur={2} color="#000000" />
    </>
  );
}
