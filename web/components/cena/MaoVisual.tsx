"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";

import { LIMITES_PADRAO } from "@/lib/fisica";
import { extrapolar, fatorPredicao, SeguidorSuave } from "@/lib/predicao";
import type { SessaoMaos } from "@/lib/sessaoMaos";
import type { V3 } from "@/lib/tipos";
import { CORES_GESTO, LIGACOES } from "./constantes";

const CIMA = new THREE.Vector3(0, 1, 0);
const PONTAS = new Set([4, 8, 12, 16, 20]);

/** Posiciona um cilindro de altura 1 entre os pontos a e b. */
function ligarCilindro(m: THREE.Object3D, a: V3, b: V3, raio: number, aux: THREE.Vector3) {
  aux.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const comp = aux.length();
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  if (comp > 1e-6) m.quaternion.setFromUnitVectors(CIMA, aux.divideScalar(comp));
  m.scale.set(raio, Math.max(comp, 1e-3), raio);
}

/** Triângulos da palma (leque a partir do pulso): dão à mão o aspecto de luva. */
const PALMA: [number, number, number][] = [[0, 1, 5], [0, 5, 9], [0, 9, 13], [0, 13, 17]];
const OPACIDADE = 0.5;

/**
 * Mão "fantasma" no estilo Meta Quest: uma luva translúcida (tubos, articulações e palma
 * com iluminação, para ter volume), colorida pelo gesto e desenhada por cima dos objetos,
 * que continuam visíveis através dela. Pistas de profundidade: anel no chão e linha vertical.
 *
 * Modo direto: desenha exatamente onde a mão foi detectada.
 * Modo fluido: prevê o deslocamento da mão inteira e o segue continuamente.
 */
export default function MaoVisual({ indice, sessaoRef, espessura = 1, pistasChao = true }: {
  indice: number;
  sessaoRef: RefObject<SessaoMaos>;
  /** Fator de espessura (no Cardboard a mão real aparece no vídeo; a 3D pode ser mais fina). */
  espessura?: number;
  pistasChao?: boolean;
}) {
  const grupo = useRef<THREE.Group>(null);
  const ossos = useRef<(THREE.Mesh | null)[]>([]);
  const juntas = useRef<(THREE.Mesh | null)[]>([]);
  const sombra = useRef<THREE.Mesh>(null);
  const prumo = useRef<THREE.Mesh>(null);
  const matSombra = useRef<THREE.MeshBasicMaterial>(null);
  const palma = useRef<THREE.Mesh>(null);
  const posPalma = useMemo(() => new Float32Array(PALMA.length * 9), []);
  const aux = useMemo(() => new THREE.Vector3(), []);
  const exRef = useRef({
    pontos: Array.from({ length: 21 }, () => [0, 0, 0] as V3),
    alvo: [0, 0, 0] as V3,
    seguidor: new SeguidorSuave(30),
    id: "",
  });
  const raioOsso = 0.05 * espessura;

  useFrame((_, delta) => {
    const ex = exRef.current;
    const s = sessaoRef.current;
    const m = s.maos[indice];
    if (!grupo.current) return;
    grupo.current.visible = !!m;
    if (!m) {
      ex.seguidor.reiniciar();
      return;
    }
    if (ex.id !== m.id) {
      ex.seguidor.reiniciar();
      ex.id = m.id;
    }
    let pega: V3;
    if (s.modo === "principal") {
      ex.seguidor.reiniciar();
      pega = m.pega;
    } else {
      const f = fatorPredicao(performance.now(), m.t, m.tAnterior);
      extrapolar(m.pega, m.pegaAnterior, f, ex.alvo);
      pega = ex.seguidor.seguir(ex.alvo, delta);
    }
    s.pegaExibida.set(m.id, pega);
    const dx = pega[0] - m.pega[0];
    const dy = pega[1] - m.pega[1];
    const dz = pega[2] - m.pega[2];
    m.pontos.forEach((p, i) => {
      ex.pontos[i][0] = p[0] + dx;
      ex.pontos[i][1] = p[1] + dy;
      ex.pontos[i][2] = p[2] + dz;
    });
    LIGACOES.forEach(([a, b], k) => {
      const osso = ossos.current[k];
      if (osso) ligarCilindro(osso, ex.pontos[a], ex.pontos[b], raioOsso, aux);
    });
    ex.pontos.forEach((p, i) => juntas.current[i]?.position.set(...p));
    if (palma.current) {
      const attr = palma.current.geometry.attributes.position as THREE.BufferAttribute;
      PALMA.forEach((tri, k) => tri.forEach((idx, v) => attr.setXYZ(3 * k + v, ...ex.pontos[idx])));
      attr.needsUpdate = true;
      palma.current.geometry.computeVertexNormals();
      palma.current.geometry.computeBoundingSphere();
    }
    if (pistasChao) {
      const chao = LIMITES_PADRAO.chao;
      sombra.current?.position.set(pega[0], chao + 0.015, pega[2]);
      if (prumo.current) ligarCilindro(prumo.current, pega, [pega[0], chao, pega[2]], 0.008, aux);
    }
    const cor = CORES_GESTO[m.gesto];
    const pintar = (malha: THREE.Mesh | null) => {
      const mat = malha?.material as THREE.MeshStandardMaterial | undefined;
      mat?.color.set(cor);
      mat?.emissive.set(cor);
    };
    ossos.current.forEach(pintar);
    juntas.current.forEach((j, i) => !PONTAS.has(i) && pintar(j));
    pintar(palma.current);
    matSombra.current?.color.set(cor);
  });

  // Material de luva: iluminado (dá volume), translúcido e sem escrever profundidade,
  // para os objetos aparecerem através da mão.
  const luva = { transparent: true, opacity: OPACIDADE, depthWrite: false, roughness: 0.35, metalness: 0, emissiveIntensity: 0.35 };

  return (
    <group ref={grupo} visible={false} renderOrder={10}>
      {LIGACOES.map((_, k) => (
        <mesh key={`o${k}`} ref={(el) => { ossos.current[k] = el; }} renderOrder={10}>
          <cylinderGeometry args={[1, 1, 1, 14]} />
          <meshStandardMaterial color="#7dd3fc" emissive="#7dd3fc" {...luva} />
        </mesh>
      ))}
      {Array.from({ length: 21 }, (_, i) => (
        <mesh key={`j${i}`} ref={(el) => { juntas.current[i] = el; }} renderOrder={10}>
          <sphereGeometry args={[(PONTAS.has(i) ? 0.06 : 0.058) * espessura, 16, 16]} />
          <meshStandardMaterial
            color={PONTAS.has(i) ? "#ffffff" : "#7dd3fc"}
            emissive={PONTAS.has(i) ? "#ffffff" : "#7dd3fc"}
            {...luva}
            opacity={PONTAS.has(i) ? 0.75 : OPACIDADE}
          />
        </mesh>
      ))}
      <mesh ref={palma} renderOrder={10}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[posPalma, 3]} />
        </bufferGeometry>
        <meshStandardMaterial color="#7dd3fc" emissive="#7dd3fc" side={THREE.DoubleSide} {...luva} opacity={0.3} />
      </mesh>
      {pistasChao && (
        <>
          <mesh ref={sombra} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.12, 0.2, 32]} />
            <meshBasicMaterial ref={matSombra} color="#7dd3fc" transparent opacity={0.85} />
          </mesh>
          <mesh ref={prumo}>
            <cylinderGeometry args={[1, 1, 1, 6]} />
            <meshBasicMaterial color="#e2e8f0" transparent opacity={0.35} />
          </mesh>
        </>
      )}
    </group>
  );
}
