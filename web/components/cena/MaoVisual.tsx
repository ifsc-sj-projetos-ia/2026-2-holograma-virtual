"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";

import { LIMITES_PADRAO } from "@/lib/fisica";
import { extrapolar, fatorPredicao, SeguidorSuave } from "@/lib/predicao";
import type { SessaoMaos } from "@/lib/sessaoMaos";
import type { V3 } from "@/lib/tipos";
import { CORES_LUVA, LIGACOES } from "./constantes";
import { criarMaterialLuva, criarPrepassLuva } from "./materialLuva";

const CIMA = new THREE.Vector3(0, 1, 0);

/** Raio dos dedos (cápsulas: cilindros e esferas com o mesmo raio, sem juntas aparentes). */
const RAIO_DEDO = 0.042;
/** A palma é preenchida com cápsulas largas (pulso → nós dos dedos e entre os nós). */
const PALMA_EXTRA: [number, number][] = [[0, 9], [0, 13], [1, 5], [5, 13], [9, 17], [2, 5]];
const FATOR_PALMA = 1.9;
/** Ossos da palma (para usar o raio largo). */
const OSSOS_PALMA = new Set(["0-1", "0-5", "0-9", "0-13", "0-17", "5-9", "9-13", "13-17", "1-5", "5-13", "9-17", "2-5"]);
const JUNTAS_PALMA = new Set([0, 1, 5, 9, 13, 17]);

const OSSOS: [number, number][] = [...LIGACOES, ...PALMA_EXTRA];
/** Superfície contínua da palma (leque a partir do pulso), para ela não ficar vazada entre as cápsulas. */
const PALMA: [number, number, number][] = [[0, 1, 2], [0, 2, 5], [0, 5, 9], [0, 9, 13], [0, 13, 17], [2, 5, 1]];

/** Posiciona um cilindro de altura 1 entre os pontos a e b. */
function ligarCilindro(m: THREE.Object3D, a: V3, b: V3, raio: number, aux: THREE.Vector3) {
  aux.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const comp = aux.length();
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  if (comp > 1e-6) m.quaternion.setFromUnitVectors(CIMA, aux.divideScalar(comp));
  m.scale.set(raio, Math.max(comp, 1e-3), raio);
}

/** Atualiza o material da luva (fora do componente: os uniforms mudam a cada quadro). */
function ajustarLuva(mat: ReturnType<typeof criarMaterialLuva>, pulso: THREE.Vector3, comprimento: number, borda: string) {
  mat.uniforms.pulso.value.copy(pulso);
  mat.uniforms.comprimento.value = Math.max(1e-4, comprimento);
  mat.uniforms.borda.value.set(borda);
}

/**
 * Mão no estilo do Meta Quest: uma silhueta cinza-azulada translúcida que some em direção
 * ao pulso (ver materialLuva.ts), e uma "gotinha" branca entre o polegar e o indicador que
 * fica mais forte conforme os dedos se aproximam da pinça. O laser fica em LaserMao.tsx.
 *
 * Modo direto: desenha exatamente onde a mão foi detectada.
 * Modo fluido: prevê o deslocamento da mão inteira e o segue continuamente.
 */
export default function MaoVisual({ indice, sessaoRef, espessura = 1, pistasChao = true }: {
  indice: number;
  sessaoRef: RefObject<SessaoMaos>;
  espessura?: number;
  pistasChao?: boolean;
}) {
  const grupo = useRef<THREE.Group>(null);
  // Cada cápsula existe duas vezes: na passada de profundidade e na de cor (mesma posição).
  const ossos = useRef<(THREE.Mesh | null)[]>([]);
  const juntas = useRef<(THREE.Mesh | null)[]>([]);
  const gota = useRef<THREE.Mesh>(null);
  const palmas = useRef<(THREE.Mesh | null)[]>([]);
  const posPalma = useMemo(() => [new Float32Array(PALMA.length * 9), new Float32Array(PALMA.length * 9)], []);
  const matGota = useRef<THREE.MeshBasicMaterial>(null);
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
  const raio = RAIO_DEDO * espessura;
  const materiais = useMemo(() => {
    const cor = criarMaterialLuva();
    const corPalma = cor.clone() as typeof cor;
    corPalma.side = THREE.DoubleSide;
    corPalma.uniforms = cor.uniforms; // mesmos uniforms (pulso, borda) que o resto da mão
    const prepassPalma = criarPrepassLuva();
    prepassPalma.side = THREE.DoubleSide;
    return { prepass: criarPrepassLuva(), cor, corPalma, prepassPalma };
  }, []);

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
    const P = ex.pontos;
    OSSOS.forEach(([a, b], k) => {
      const r = OSSOS_PALMA.has(`${a}-${b}`) ? raio * FATOR_PALMA : raio;
      for (const passada of [0, 1]) {
        const osso = ossos.current[2 * k + passada];
        if (osso) ligarCilindro(osso, P[a], P[b], r, aux);
      }
    });
    P.forEach((p, i) => {
      juntas.current[2 * i]?.position.set(...p);
      juntas.current[2 * i + 1]?.position.set(...p);
    });
    for (const malha of palmas.current) {
      if (!malha) continue;
      const attr = malha.geometry.attributes.position as THREE.BufferAttribute;
      PALMA.forEach((tri, k) => tri.forEach((idx, v) => attr.setXYZ(3 * k + v, ...P[idx])));
      attr.needsUpdate = true;
      malha.geometry.computeVertexNormals();
      malha.geometry.computeBoundingSphere();
    }

    // Pulso (no mundo) e tamanho da mão: o material some em direção ao pulso.
    const pulso = grupo.current.localToWorld(new THREE.Vector3(...P[0]));
    const nos = grupo.current.localToWorld(aux.set(...P[9]));
    ajustarLuva(materiais.cor, pulso, nos.distanceTo(pulso) * 1.6, CORES_LUVA[m.gesto]);

    // Gotinha da pinça: entre as pontas do polegar e do indicador, mais forte perto da pinça.
    if (gota.current && matGota.current) {
      const d = Math.hypot(P[4][0] - P[8][0], P[4][1] - P[8][1], P[4][2] - P[8][2]);
      const fechando = Math.max(0, Math.min(1, 1 - (d - raio * 2) / (raio * 8)));
      gota.current.position.set((P[4][0] + P[8][0]) / 2, (P[4][1] + P[8][1]) / 2, (P[4][2] + P[8][2]) / 2);
      gota.current.visible = !m.segurando;
      gota.current.scale.setScalar(raio * (0.45 + 0.35 * fechando));
      matGota.current.opacity = 0.35 + 0.6 * fechando;
    }

    if (pistasChao) {
      const chao = LIMITES_PADRAO.chao;
      sombra.current?.position.set(pega[0], chao + 0.015, pega[2]);
      if (prumo.current) ligarCilindro(prumo.current, pega, [pega[0], chao, pega[2]], 0.008, aux);
    }
  });

  return (
    <group ref={grupo} visible={false}>
      {OSSOS.map((_, k) =>
        [0, 1].map((passada) => (
          <mesh
            key={`o${k}-${passada}`}
            ref={(el) => { ossos.current[2 * k + passada] = el; }}
            renderOrder={10 + passada}
            material={passada === 0 ? materiais.prepass : materiais.cor}
          >
            <cylinderGeometry args={[1, 1, 1, 16, 1, true]} />
          </mesh>
        )),
      )}
      {Array.from({ length: 21 }, (_, i) =>
        [0, 1].map((passada) => (
          <mesh
            key={`j${i}-${passada}`}
            ref={(el) => { juntas.current[2 * i + passada] = el; }}
            renderOrder={10 + passada}
            material={passada === 0 ? materiais.prepass : materiais.cor}
          >
            <sphereGeometry args={[raio * (JUNTAS_PALMA.has(i) ? FATOR_PALMA : 1), 16, 12]} />
          </mesh>
        )),
      )}
      {[0, 1].map((passada) => (
        <mesh
          key={`palma-${passada}`}
          ref={(el) => { palmas.current[passada] = el; }}
          renderOrder={10 + passada}
          material={passada === 0 ? materiais.prepassPalma : materiais.corPalma}
        >
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[posPalma[passada], 3]} />
          </bufferGeometry>
        </mesh>
      ))}
      <mesh ref={gota} renderOrder={12}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial ref={matGota} color="#ffffff" transparent depthWrite={false} depthTest={false} />
      </mesh>
      {pistasChao && (
        <>
          <mesh ref={sombra} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.12, 0.2, 32]} />
            <meshBasicMaterial ref={matSombra} color="#cbd5e1" transparent opacity={0.6} />
          </mesh>
          <mesh ref={prumo}>
            <cylinderGeometry args={[1, 1, 1, 6]} />
            <meshBasicMaterial color="#e2e8f0" transparent opacity={0.3} />
          </mesh>
        </>
      )}
    </group>
  );
}
