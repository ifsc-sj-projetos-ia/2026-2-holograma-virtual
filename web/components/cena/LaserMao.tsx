"use client";

import { Billboard } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import * as THREE from "three";

import type { SessaoMaos } from "@/lib/sessaoMaos";

const CIMA = new THREE.Vector3(0, 1, 0);

/**
 * Laser da mão, como nas mãos do Meta Quest sem controles: um feixe fino sai da mão (meio
 * da pinça, ou ponta do indicador ao apontar) e termina num cursor. Com um objeto na mira o
 * cursor cresce e o objeto acende; pinçar ou fechar a mão puxa o objeto até a mão.
 * Some enquanto a mão segura algo. A lógica da mira fica em lib/interacao.ts.
 */
export default function LaserMao({ indice, sessaoRef, escala = 1 }: {
  indice: number;
  sessaoRef: RefObject<SessaoMaos>;
  /** Tamanho do cursor e espessura do feixe (menor no AR, onde 1 unidade ≈ 20 cm). */
  escala?: number;
}) {
  const grupo = useRef<THREE.Group>(null);
  const feixe = useRef<THREE.Mesh>(null);
  const cursor = useRef<THREE.Group>(null);
  const matCursor = useRef<THREE.MeshBasicMaterial>(null);
  const matPonto = useRef<THREE.MeshBasicMaterial>(null);
  const aux = useRef(new THREE.Vector3());

  useFrame(() => {
    const s = sessaoRef.current;
    const m = s.maos[indice];
    const mira = m && !m.segurando ? s.interacao.miras.get(m.id) : undefined;
    if (!grupo.current) return;
    grupo.current.visible = !!mira;
    if (!m || !mira) return;
    const o = m.raio.origem;
    const f = mira.fim;
    const v = aux.current.set(f[0] - o[0], f[1] - o[1], f[2] - o[2]);
    const comp = v.length();
    if (feixe.current) {
      feixe.current.position.set((o[0] + f[0]) / 2, (o[1] + f[1]) / 2, (o[2] + f[2]) / 2);
      if (comp > 1e-6) feixe.current.quaternion.setFromUnitVectors(CIMA, v.divideScalar(comp));
      feixe.current.scale.set(0.014 * escala, Math.max(comp, 1e-3), 0.014 * escala);
    }
    const naMira = mira.id !== null;
    cursor.current?.position.set(f[0], f[1], f[2]);
    // Como no Quest: o cursor encolhe conforme a pinça fecha (mostra que o "clique" vem aí).
    cursor.current?.scale.setScalar((naMira ? 1.6 : 1) * (1 - 0.55 * m.forcaPinca) * escala);
    if (matCursor.current) matCursor.current.opacity = naMira ? 0.95 : 0.55;
    if (matPonto.current) matPonto.current.opacity = naMira ? 1 : 0.7;
  });

  return (
    <group ref={grupo} visible={false}>
      <mesh ref={feixe} renderOrder={11}>
        <cylinderGeometry args={[1, 1, 1, 8, 1, true]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          depthTest={false}
          vertexShader={`varying float vT; void main() { vT = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
          fragmentShader={`varying float vT; void main() { gl_FragColor = vec4(1.0, 1.0, 1.0, 0.85 * smoothstep(0.0, 0.3, vT) * (1.0 - 0.25 * vT)); }`}
        />
      </mesh>
      <group ref={cursor}>
        <Billboard>
          <mesh renderOrder={12}>
            <ringGeometry args={[0.035, 0.05, 32]} />
            <meshBasicMaterial ref={matCursor} color="#ffffff" transparent depthWrite={false} depthTest={false} />
          </mesh>
          <mesh renderOrder={12}>
            <circleGeometry args={[0.013, 16]} />
            <meshBasicMaterial ref={matPonto} color="#ffffff" transparent depthWrite={false} depthTest={false} />
          </mesh>
        </Billboard>
      </group>
    </group>
  );
}
