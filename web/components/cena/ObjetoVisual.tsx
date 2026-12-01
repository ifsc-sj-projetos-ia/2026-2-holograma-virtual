"use client";

import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import type * as THREE from "three";

import type { FormaObjeto } from "@/lib/interacao";
import type { SessaoMaos } from "@/lib/sessaoMaos";

/** Formas proporcionais ao raio de colisão (as medidas abaixo são para raio 0,35). */
function Geometria({ forma, raio }: { forma: FormaObjeto; raio: number }) {
  const k = raio / 0.35;
  switch (forma) {
    case "cubo": return <boxGeometry args={[0.55 * k, 0.55 * k, 0.55 * k]} />;
    case "esfera": return <sphereGeometry args={[0.35 * k, 24, 24]} />;
    case "cilindro": return <cylinderGeometry args={[0.28 * k, 0.28 * k, 0.6 * k, 32]} />;
    case "cone": return <coneGeometry args={[0.32 * k, 0.6 * k, 32]} />;
    case "toro": return <torusGeometry args={[0.26 * k, 0.11 * k, 24, 48]} />;
  }
}

/**
 * Atualiza um objeto 3D (malha ou grupo) a partir do estado da interação.
 * Segurado: acompanha a posição exibida da mão e brilha; ao alcance: brilha menos.
 * (O objeto fica sempre opaco; quem é translúcida é a mão.)
 */
export function useAtualizarObjeto(
  id: string,
  sessaoRef: RefObject<SessaoMaos>,
  obj: RefObject<THREE.Object3D | null>,
  materiais: () => THREE.MeshStandardMaterial[],
  inclinacao = 0.25,
  /** Brilho próprio em repouso (o Sol brilha sempre). */
  brilhoBase = 0.06,
) {
  useFrame(() => {
    const s = sessaoRef.current;
    const o = s.interacao.objeto(id);
    const alvo = obj.current;
    if (!o || !alvo) return;
    const mao = s.maos.find((m) => m.segurando === id);
    const exibida = mao && s.pegaExibida.get(mao.id);
    if (mao && exibida) {
      alvo.position.set(o.pos[0] + exibida[0] - mao.pega[0], o.pos[1] + exibida[1] - mao.pega[1], o.pos[2] + exibida[2] - mao.pega[2]);
    } else {
      alvo.position.set(...o.pos);
    }
    alvo.rotation.set(inclinacao, o.rotY, o.rot);
    alvo.scale.setScalar(o.escala);
    const alcancavel = s.maos.some((m) => m.alvo === id);
    for (const m of materiais()) {
      m.emissiveIntensity = Math.max(brilhoBase, o.seguradoPor ? 0.5 : alcancavel ? 0.35 : 0.06);
    }
  });
}

/** Objeto com forma primitiva (usado quando não há modelo 3D, ou como reserva). */
export default function ObjetoVisual({ id, forma, cor, raio, sessaoRef }: {
  id: string; forma: FormaObjeto; cor: string; raio: number; sessaoRef: RefObject<SessaoMaos>;
}) {
  const malha = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.MeshStandardMaterial>(null);
  useAtualizarObjeto(id, sessaoRef, malha, () => (material.current ? [material.current] : []), forma === "toro" ? 0.4 : 0.25);
  return (
    <mesh ref={malha} castShadow>
      <Geometria forma={forma} raio={raio} />
      <meshStandardMaterial ref={material} color={cor} emissive={cor} roughness={0.35} metalness={0.1} />
    </mesh>
  );
}
