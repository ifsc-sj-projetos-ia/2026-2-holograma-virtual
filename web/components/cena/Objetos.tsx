"use client";

import { useAnimations, useGLTF, useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import * as THREE from "three";

import type { DefinicaoObjeto } from "@/lib/interacao";
import type { SessaoMaos } from "@/lib/sessaoMaos";
import Montagem from "./Montagem";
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
  const { scene, animations } = useGLTF(def.modelo!);
  const grupo = useRef<THREE.Group>(null);
  const { copia, materiais, escala, centro } = useMemo(() => {
    const copia = scene.clone(true);
    const materiais: THREE.MeshStandardMaterial[] = [];
    copia.traverse((o) => {
      const malha = o as THREE.Mesh;
      if (!malha.isMesh) return;
      malha.castShadow = true;
      const m = (malha.material as THREE.MeshStandardMaterial).clone();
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
      {def.animacao && animations.length > 0 && (
        <Animacao id={def.id} clipes={animations} raiz={copia} repouso={def.animacao} sessaoRef={sessaoRef} />
      )}
    </group>
  );
}

/** Toca a animação de repouso do GLB em laço; segurado, o animal dança (se o modelo tiver "dance"). */
function Animacao({ id, clipes, raiz, repouso, sessaoRef }: {
  id: string; clipes: THREE.AnimationClip[]; raiz: THREE.Object3D; repouso: string; sessaoRef: RefObject<SessaoMaos>;
}) {
  const { actions } = useAnimations(clipes, raiz);
  const atual = useRef<string | null>(null);
  useEffect(() => () => void Object.values(actions).forEach((a) => a?.stop()), [actions]);
  useFrame(() => {
    const segurado = !!sessaoRef.current.interacao.objeto(id)?.seguradoPor;
    const nome = segurado && actions.dance ? "dance" : repouso;
    if (nome === atual.current) return;
    if (atual.current) actions[atual.current]?.fadeOut(0.25);
    actions[nome]?.reset().fadeIn(0.25).play();
    atual.current = nome;
  });
  return null;
}

/** Fotos (texturas de cor) ficam em sRGB, ajustadas no carregamento. */
function emSRGB(t: THREE.Texture | THREE.Texture[]) {
  for (const x of Array.isArray(t) ? t : [t]) x.colorSpace = THREE.SRGBColorSpace;
}

/** Esfera com textura equirretangular (planetas), anel opcional (Saturno) e giro lento. */
function ObjetoTexturizado({ def, sessaoRef }: { def: DefinicaoObjeto; sessaoRef: RefObject<SessaoMaos> }) {
  const mapa = useTexture(def.textura!, emSRGB);
  const grupo = useRef<THREE.Group>(null);
  const globo = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.MeshStandardMaterial>(null);
  useAtualizarObjeto(def.id, sessaoRef, grupo, () => (material.current ? [material.current] : []), 0.4, def.brilhaSozinho ? 1 : 0.06);
  useFrame((_, dt) => {
    if (globo.current) globo.current.rotation.y += dt * 0.25;
  });
  return (
    <group ref={grupo}>
      <mesh ref={globo} castShadow={!def.brilhaSozinho}>
        <sphereGeometry args={[def.raio, 48, 32]} />
        <meshStandardMaterial ref={material} map={mapa} emissive="#ffffff" emissiveMap={mapa} roughness={0.9} metalness={0} />
      </mesh>
      {def.anel && <Anel url={def.anel} raio={def.raio} />}
    </group>
  );
}

/** Anel plano com a textura radial (faixa 1D: u = distância ao centro). */
function Anel({ url, raio }: { url: string; raio: number }) {
  const textura = useTexture(url, emSRGB);
  const geometria = useMemo(() => {
    const [dentro, fora] = [raio * 1.25, raio * 2.2];
    const g = new THREE.RingGeometry(dentro, fora, 96, 1);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, (r - dentro) / (fora - dentro), 0.5);
    }
    return g;
  }, [raio]);
  return (
    <mesh geometry={geometria} rotation={[-Math.PI / 2 + 0.35, 0, 0]}>
      <meshStandardMaterial map={textura} transparent side={THREE.DoubleSide} depthWrite={false} roughness={1} />
    </mesh>
  );
}

/** Todos os objetos da cena: modelo 3D quando houver, forma primitiva como reserva. */
export default function Objetos({ objetos, sessaoRef }: { objetos: DefinicaoObjeto[]; sessaoRef: RefObject<SessaoMaos> }) {
  return (
    <>
      {objetos.map((d) => {
        const primitivo = <ObjetoVisual id={d.id} forma={d.forma} cor={d.cor} raio={d.raio} sessaoRef={sessaoRef} />;
        if (d.montagem) return <Montagem key={d.id} def={d} sessaoRef={sessaoRef} />;
        const conteudo = d.modelo ? (
          <ObjetoModelo def={d} sessaoRef={sessaoRef} />
        ) : d.textura ? (
          <ObjetoTexturizado def={d} sessaoRef={sessaoRef} />
        ) : null;
        if (!conteudo) return <group key={d.id}>{primitivo}</group>;
        return (
          <LimiteErro key={d.id} reserva={primitivo}>
            <Suspense fallback={primitivo}>{conteudo}</Suspense>
          </LimiteErro>
        );
      })}
    </>
  );
}
