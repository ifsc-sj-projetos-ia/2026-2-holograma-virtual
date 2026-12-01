"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, type RefObject } from "react";
import * as THREE from "three";

import { girarEmTorno, quaternionDispositivo, type LeituraOrientacao } from "@/lib/orientacao";
import type { SessaoMaos } from "@/lib/sessaoMaos";
import type { V3 } from "@/lib/tipos";

export interface EstadoCabeca {
  leitura: LeituraOrientacao | null;
  alphaZero: number;
}

/**
 * Cardboard: gira a câmera com o giroscópio e renderiza a cena em tela dividida
 * (uma imagem por olho, com distância entre os olhos). Assume a renderização
 * (prioridade 1 no useFrame).
 */
export default function CabecaEstereo({ posicao, cabecaRef, sessaoRef, estereo }: {
  posicao: V3;
  cabecaRef: RefObject<EstadoCabeca>;
  sessaoRef: RefObject<SessaoMaos>;
  estereo: boolean;
}) {
  const q = useMemo(() => new THREE.Quaternion(), []);
  // Câmera → mundo: a mão acompanha o olhar; os objetos ficam fixos no mundo.
  const paraMundo = useMemo(() => girarEmTorno(q, posicao), [q, posicao]);
  const camEstereo = useMemo(() => {
    const s = new THREE.StereoCamera();
    s.eyeSep = 0.064 * 3; // a cena está em "unidades" ~1/3 de metro
    return s;
  }, []);

  useFrame(({ gl, scene, camera, size }) => {
    const cab = cabecaRef.current;
    const anguloTela = typeof screen !== "undefined" ? screen.orientation?.angle ?? 0 : 0;
    if (cab.leitura) quaternionDispositivo(cab.leitura, anguloTela, cab.alphaZero, q);
    camera.position.set(...posicao);
    camera.quaternion.copy(q);
    camera.updateMatrixWorld();
    sessaoRef.current.paraMundo = paraMundo;

    const cam = camera as THREE.PerspectiveCamera;
    if (!estereo) {
      if (cam.aspect !== size.width / size.height) {
        cam.aspect = size.width / size.height;
        cam.updateProjectionMatrix();
      }
      gl.setScissorTest(false);
      gl.setViewport(0, 0, size.width, size.height);
      gl.clear();
      gl.render(scene, cam);
      return;
    }
    const meia = size.width / 2;
    cam.aspect = meia / size.height;
    cam.updateProjectionMatrix();
    camEstereo.update(cam);
    gl.setScissorTest(true);
    gl.clear();
    for (const [olho, x] of [[camEstereo.cameraL, 0], [camEstereo.cameraR, meia]] as const) {
      gl.setScissor(x, 0, meia, size.height);
      gl.setViewport(x, 0, meia, size.height);
      gl.render(scene, olho);
    }
    gl.setScissorTest(false);
  }, 1);

  return null;
}
