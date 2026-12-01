"use client";

import { ContactShadows, Grid, Stars } from "@react-three/drei";

import { LIMITES_PADRAO } from "@/lib/fisica";

/**
 * "sala": fundo escuro com grade ciano (modo PC: a mão se destaca por contraste).
 * "ar": fundo transparente (modo Cardboard: a câmera aparece atrás) e grade discreta.
 */
export default function Cenario({ tipo, fundo = "#0b1120", estrelas = false }: {
  /** sala: PC · ar: Cardboard (grade infinita) · mesa: AR 6DoF (tapete holográfico do tamanho da cena). */
  tipo: "sala" | "ar" | "mesa";
  /** Cor do fundo no modo "sala" (cada cenário pode ter a sua). */
  fundo?: string;
  /** Céu estrelado (Sistema Solar, só no modo "sala": no Cardboard o fundo é a câmera). */
  estrelas?: boolean;
}) {
  const chao = LIMITES_PADRAO.chao;
  return (
    <>
      {tipo === "sala" && (
        <>
          <color attach="background" args={[fundo]} />
          <fog attach="fog" args={[fundo, 7, 18]} />
          {estrelas && <Stars radius={40} depth={30} count={2500} factor={3} fade speed={0.5} />}
        </>
      )}
      <ambientLight intensity={tipo === "sala" ? 0.55 : 0.9} />
      <directionalLight position={[3, 6, 4]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
      {tipo === "mesa" ? (
        <Grid
          position={[0, chao, 0]}
          args={[5.2, 3.6]}
          cellColor="#38bdf8"
          sectionColor="#38bdf8"
          sectionSize={1.3}
          cellSize={0.26}
          sectionThickness={1.2}
          cellThickness={0.5}
          fadeDistance={60}
        />
      ) : (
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
      )}
      {/* Sombra de contato: no AR fica de fora (cara no celular e desenha fora do alvo da sessão). */}
      {tipo !== "mesa" && <ContactShadows position={[0, chao + 0.01, 0]} opacity={0.7} scale={10} blur={2} color="#000000" />}
    </>
  );
}
