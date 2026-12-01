"use client";

import { useGLTF } from "@react-three/drei";
import { Component, Suspense, useMemo, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";

import type { DefinicaoObjeto } from "@/lib/interacao";
import type { SessaoMaos } from "@/lib/sessaoMaos";
import ObjetoVisual, { useAtualizarObjeto } from "./ObjetoVisual";

/** Se o modelo 3D falhar ao carregar, mostra a forma primitiva no lugar. */
class LimiteErro extends Component<{ reserva: ReactNode; children: ReactNode }, { falhou: boolean }> {
  state = { falhou: false };
  static getDerivedStateFromError() {
    return { falhou: true };
  }
  render() {
    return this.state.falhou ? this.props.reserva : this.props.children;
  }
}

/** Modelo GLB pronto. Materiais clonados por instância (o brilho e a transparência são individuais). */
function ObjetoModelo({ def, sessaoRef }: { def: DefinicaoObjeto; sessaoRef: RefObject<SessaoMaos> }) {
  const { scene } = useGLTF(def.modelo!);
  const grupo = useRef<THREE.Group>(null);
  const { copia, materiais, escala, centro } = useMemo(() => {
    const copia = scene.clone(true);
    const materiais: THREE.MeshStandardMaterial[] = [];
    copia.traverse((o) => {
      const malha = o as THREE.Mesh;
      if (!malha.isMesh) return;
      malha.castShadow = true;
      const m = (malha.material as THREE.MeshStandardMaterial).clone();
      m.transparent = true;
      m.emissive = new THREE.Color("#ffffff");
      m.emissiveMap = m.map; // brilha com as cores da própria textura
      m.emissiveIntensity = 0.08;
      malha.material = m;
      materiais.push(m);
    });
    // Mede o tamanho real do modelo e o ajusta ao raio de colisão, centralizado.
    const caixa = new THREE.Box3().setFromObject(copia);
    const tamanho = caixa.getSize(new THREE.Vector3());
    const escala = ((2 * def.raio) / Math.max(tamanho.x, tamanho.y, tamanho.z, 1e-6)) * (def.escalaModelo ?? 1);
    const centro = caixa.getCenter(new THREE.Vector3()).multiplyScalar(-escala);
    return { copia, materiais, escala, centro };
  }, [scene, def.raio, def.escalaModelo]);
  useAtualizarObjeto(def.id, sessaoRef, grupo, () => materiais, 0);
  return (
    <group ref={grupo}>
      <primitive object={copia} scale={escala} position={centro} />
    </group>
  );
}

/** Todos os objetos da cena: modelo 3D quando houver, forma primitiva como reserva. */
export default function Objetos({ objetos, sessaoRef }: { objetos: DefinicaoObjeto[]; sessaoRef: RefObject<SessaoMaos> }) {
  return (
    <>
      {objetos.map((d) => {
        const primitivo = <ObjetoVisual id={d.id} forma={d.forma} cor={d.cor} sessaoRef={sessaoRef} />;
        if (!d.modelo) return <group key={d.id}>{primitivo}</group>;
        return (
          <LimiteErro key={d.id} reserva={primitivo}>
            <Suspense fallback={primitivo}>
              <ObjetoModelo def={d} sessaoRef={sessaoRef} />
            </Suspense>
          </LimiteErro>
        );
      })}
    </>
  );
}
