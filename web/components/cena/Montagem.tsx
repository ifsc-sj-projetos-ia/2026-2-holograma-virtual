"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";

import type { DefinicaoObjeto } from "@/lib/interacao";
import { deslocamentoPeca, MONTAGENS, type Peca } from "@/lib/montagens";
import type { SessaoMaos } from "@/lib/sessaoMaos";
import { useAtualizarObjeto } from "./ObjetoVisual";

/** Perfil de engrenagem (dentes trapezoidais) extrudado, com furo para o eixo. Eixo de giro: z. */
function geometriaEngrenagem(raio: number, dentes: number, espessura: number): THREE.ExtrudeGeometry {
  const altura = raio * 0.16;
  const base = raio - altura * 0.6;
  const topo = base + altura;
  const forma = new THREE.Shape();
  for (let i = 0; i < dentes; i++) {
    const a = (i / dentes) * Math.PI * 2;
    const passo = (Math.PI * 2) / dentes;
    const pontos: [number, number][] = [
      [base, a],
      [topo, a + passo * 0.18],
      [topo, a + passo * 0.42],
      [base, a + passo * 0.6],
    ];
    pontos.forEach(([r, ang], k) => {
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (i === 0 && k === 0) forma.moveTo(x, y);
      else forma.lineTo(x, y);
    });
  }
  forma.closePath();
  const furo = new THREE.Path();
  furo.absarc(0, 0, raio * 0.22, 0, Math.PI * 2, true);
  forma.holes.push(furo);
  const g = new THREE.ExtrudeGeometry(forma, { depth: espessura, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1 });
  g.translate(0, 0, -espessura / 2);
  return g;
}

function geometriaPeca(p: Peca): THREE.BufferGeometry {
  const [a, b, c] = p.medidas;
  switch (p.tipo) {
    case "caixa":
      return new THREE.BoxGeometry(a, b, c);
    case "engrenagem":
      return geometriaEngrenagem(a, p.dentes ?? 12, b);
    case "eixo":
      return new THREE.CylinderGeometry(a, a, b, 20).rotateX(Math.PI / 2);
    case "rolamento":
      return new THREE.TorusGeometry(a, a * 0.38, 12, 32);
    case "parafuso":
      return new THREE.CylinderGeometry(a, a, b, 10);
  }
}

/**
 * Conjunto mecânico com vista explodida (Oficina). O objeto inteiro é segurado, girado e
 * arremessado como qualquer outro; duas mãos afastando o abrem (lib/interacao.ts) e cada
 * peça vai para a sua posição de "explosão". Montado, as engrenagens giram engrenadas.
 */
export default function Montagem({ def, sessaoRef }: { def: DefinicaoObjeto; sessaoRef: RefObject<SessaoMaos> }) {
  const montagem = MONTAGENS[def.montagem!];
  const grupo = useRef<THREE.Group>(null);
  const pecas = useRef<(THREE.Mesh | null)[]>([]);
  const giros = useRef<number[]>(montagem.pecas.map(() => 0));
  const recursos = useMemo(
    () =>
      montagem.pecas.map((p) => ({
        geometria: geometriaPeca(p),
        material: new THREE.MeshStandardMaterial({
          color: p.cor,
          metalness: p.translucida ? 0.2 : 0.75,
          roughness: p.translucida ? 0.25 : 0.32,
          transparent: true,
          opacity: p.translucida ? 0.28 : 1,
          depthWrite: !p.translucida,
          emissive: new THREE.Color(p.cor),
          emissiveIntensity: 0.05,
          side: p.translucida ? THREE.DoubleSide : THREE.FrontSide,
        }),
      })),
    [montagem],
  );
  useAtualizarObjeto(def.id, sessaoRef, grupo, () => recursos.map((r) => r.material), 0);

  useFrame((_, dt) => {
    const it = sessaoRef.current.interacao;
    const o = it.objeto(def.id);
    if (!o) return;
    const selecionada = it.info?.objetoId === def.id ? it.info.id.split("/")[1] : undefined;
    const montado = o.explosao < 0.04;
    montagem.pecas.forEach((p, k) => {
      const malha = pecas.current[k];
      if (!malha) return;
      malha.position.set(...deslocamentoPeca(p, o.explosao));
      if (p.giro && montado) giros.current[k] += p.giro * Math.PI * 2 * dt;
      malha.rotation.z = giros.current[k];
      destacar(recursos[k].material, p, selecionada);
    });
  });

  return (
    <group ref={grupo}>
      {montagem.pecas.map((p, k) => (
        <mesh
          key={p.id}
          ref={(el) => { pecas.current[k] = el; }}
          geometry={recursos[k].geometria}
          material={recursos[k].material}
          castShadow={!p.translucida}
          renderOrder={p.translucida ? 2 : 0}
        />
      ))}
    </group>
  );
}

/** A peça apontada acende; com uma peça selecionada, as outras ficam esmaecidas. */
function destacar(mat: THREE.MeshStandardMaterial, p: Peca, selecionada: string | undefined) {
  const base = p.translucida ? 0.28 : 1;
  if (!selecionada) {
    mat.opacity = base;
    return;
  }
  const esta = selecionada === p.id;
  mat.opacity = esta ? Math.max(base, 0.9) : base * 0.25;
  if (esta) mat.emissiveIntensity = 0.6;
}
