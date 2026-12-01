"use client";

import { Billboard, Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState, type RefObject } from "react";
import type * as THREE from "three";

import type { InfoApontada } from "@/lib/interacao";
import type { SessaoMaos } from "@/lib/sessaoMaos";
import { falar } from "@/lib/voz";

const FONTE = "/fontes/Geist-Regular.ttf";
const LARGURA = 1.5;
const ALTURA = 0.74;

/**
 * Cartão 3D com o nome e a curiosidade do que está sendo apontado (☝️ por 0,4 s).
 * É desenhado na cena (não em HTML), então aparece nos dois olhos do Cardboard. Fica acima
 * do objeto ou da peça, sempre virado para quem olha, e lê o texto em voz alta (opcional).
 * Também mostra um anel de progresso no alvo enquanto a seleção não completa.
 */
export default function CartaoInfo({ sessaoRef, voz, escala = 1 }: {
  sessaoRef: RefObject<SessaoMaos>;
  voz: boolean;
  /** Tamanho do cartão (menor no AR, onde 1 unidade ≈ 20 cm). */
  escala?: number;
}) {
  const [info, setInfo] = useState<InfoApontada | null>(null);
  const cartao = useRef<THREE.Group>(null);
  const anel = useRef<THREE.Group>(null);
  const matAnel = useRef<THREE.MeshBasicMaterial>(null);
  const vozRef = useRef(voz);
  useEffect(() => {
    vozRef.current = voz;
  }, [voz]);

  useFrame(() => {
    const it = sessaoRef.current.interacao;
    // Muda o conteúdo só quando a seleção muda (o resto é posição, quadro a quadro).
    if ((it.info?.id ?? null) !== (info?.id ?? null)) {
      setInfo(it.info);
      if (it.info && vozRef.current) falar(`${it.info.titulo}. ${it.info.texto}`);
    }
    const alvo = it.info ? it.posicaoAlvo(it.info.id) : null;
    if (cartao.current) {
      cartao.current.visible = !!alvo;
      if (alvo) cartao.current.position.set(alvo.pos[0], alvo.pos[1] + alvo.raio + (ALTURA / 2 + 0.12) * escala, alvo.pos[2]);
    }
    // Anel de progresso: no alvo apontado, antes de selecionar.
    const apontado = [...it.apontado.values()][0];
    const emProgresso = apontado && apontado.progresso < 1 ? it.posicaoAlvo(apontado.id) : null;
    if (anel.current) {
      anel.current.visible = !!emProgresso;
      if (emProgresso) {
        anel.current.position.set(...emProgresso.pos);
        anel.current.scale.setScalar(emProgresso.raio * (0.9 + 0.5 * apontado!.progresso));
      }
    }
    if (matAnel.current && apontado) matAnel.current.opacity = 0.25 + 0.7 * apontado.progresso;
  });

  return (
    <>
      <group ref={anel} visible={false}>
        <Billboard>
          <mesh renderOrder={13}>
            <ringGeometry args={[1.05, 1.15, 48]} />
            <meshBasicMaterial ref={matAnel} color="#ffffff" transparent depthWrite={false} depthTest={false} />
          </mesh>
        </Billboard>
      </group>
      <group ref={cartao} visible={false}>
        <Billboard>
          <group scale={escala}>
            <mesh renderOrder={14} position={[0, 0, -0.002]}>
              <planeGeometry args={[LARGURA + 0.02, ALTURA + 0.02]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.22} depthWrite={false} depthTest={false} />
            </mesh>
            <mesh renderOrder={15}>
              <planeGeometry args={[LARGURA, ALTURA]} />
              <meshBasicMaterial color="#050505" transparent opacity={0.86} depthWrite={false} depthTest={false} />
            </mesh>
            {info && (
              <>
                <Text
                  font={FONTE}
                  fontSize={0.12}
                  color="#ffffff"
                  anchorX="left"
                  anchorY="top"
                  position={[-LARGURA / 2 + 0.09, ALTURA / 2 - 0.08, 0.001]}
                  maxWidth={LARGURA - 0.18}
                  renderOrder={16}
                  material-depthTest={false}
                >
                  {info.titulo}
                </Text>
                <Text
                  font={FONTE}
                  fontSize={0.068}
                  lineHeight={1.35}
                  color="#bdbdbd"
                  anchorX="left"
                  anchorY="top"
                  position={[-LARGURA / 2 + 0.09, ALTURA / 2 - 0.26, 0.001]}
                  maxWidth={LARGURA - 0.18}
                  renderOrder={16}
                  material-depthTest={false}
                >
                  {info.texto}
                </Text>
              </>
            )}
          </group>
        </Billboard>
      </group>
    </>
  );
}
