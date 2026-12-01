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

/**
 * Mão "holográfica" de alto contraste: ossos como tubos e articulações coloridos pelo gesto,
 * sem sombreamento. Pistas de profundidade: anel no chão e linha vertical até ele.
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
  const aux = useMemo(() => new THREE.Vector3(), []);
  const exRef = useRef({
    pontos: Array.from({ length: 21 }, () => [0, 0, 0] as V3),
    alvo: [0, 0, 0] as V3,
    seguidor: new SeguidorSuave(30),
    id: "",
  });
  const raioOsso = 0.04 * espessura;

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
    if (pistasChao) {
      const chao = LIMITES_PADRAO.chao;
      sombra.current?.position.set(pega[0], chao + 0.015, pega[2]);
      if (prumo.current) ligarCilindro(prumo.current, pega, [pega[0], chao, pega[2]], 0.008, aux);
    }
    const cor = CORES_GESTO[m.gesto];
    for (const osso of ossos.current) (osso?.material as THREE.MeshBasicMaterial | undefined)?.color.set(cor);
    juntas.current.forEach((j, i) => {
      if (j && !PONTAS.has(i)) (j.material as THREE.MeshBasicMaterial).color.set(cor);
    });
    matSombra.current?.color.set(cor);
  });

  return (
    <group ref={grupo} visible={false}>
      {LIGACOES.map((_, k) => (
        <mesh key={`o${k}`} ref={(el) => { ossos.current[k] = el; }}>
          <cylinderGeometry args={[1, 1, 1, 10]} />
          <meshBasicMaterial color="#7dd3fc" />
        </mesh>
      ))}
      {Array.from({ length: 21 }, (_, i) => (
        <mesh key={`j${i}`} ref={(el) => { juntas.current[i] = el; }}>
          <sphereGeometry args={[(PONTAS.has(i) ? 0.05 : 0.045) * espessura, 14, 14]} />
          <meshBasicMaterial color={PONTAS.has(i) ? "#ffffff" : "#7dd3fc"} />
        </mesh>
      ))}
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
