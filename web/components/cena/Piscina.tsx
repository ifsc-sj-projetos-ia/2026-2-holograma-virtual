"use client";

import { LIMITES_PISCINA } from "@/lib/catalogo";

const ALTURA = 0.55;
const ESPESSURA = 0.08;

/** Bordas da piscina de bolinhas (só visual; as paredes da física são os limites). */
export default function Piscina() {
  const { xMin, xMax, zMin, zMax, chao } = LIMITES_PISCINA;
  const cx = (xMin + xMax) / 2;
  const cz = (zMin + zMax) / 2;
  const largura = xMax - xMin;
  const fundo = zMax - zMin;
  const y = chao + ALTURA / 2;
  const paredes: [number, number, number, number, number][] = [
    [cx, zMin - ESPESSURA / 2, largura + 2 * ESPESSURA, ESPESSURA, 0],
    [cx, zMax + ESPESSURA / 2, largura + 2 * ESPESSURA, ESPESSURA, 0],
    [xMin - ESPESSURA / 2, cz, ESPESSURA, fundo, 0],
    [xMax + ESPESSURA / 2, cz, ESPESSURA, fundo, 0],
  ];
  return (
    <group>
      <mesh position={[cx, chao + 0.005, cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[largura, fundo]} />
        <meshStandardMaterial color="#0e7490" roughness={0.9} />
      </mesh>
      {paredes.map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, y, z]} castShadow receiveShadow>
          <boxGeometry args={[w, ALTURA, d]} />
          <meshStandardMaterial color="#38bdf8" transparent opacity={0.35} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
}
