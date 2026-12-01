"use client";

import { useFrame } from "@react-three/fiber";
import type { RefObject } from "react";

import type { RastreadorAssincrono } from "@/lib/rastreadorAssincrono";
import type { SessaoMaos } from "@/lib/sessaoMaos";

/**
 * A cada quadro de renderização: envia o quadro novo da câmera ao detector (se livre)
 * e avança a física. O resultado da detecção chega por callback (processarDeteccao).
 */
export default function Logica({ video, rastreador, sessaoRef, antes }: {
  video: HTMLVideoElement;
  rastreador: RastreadorAssincrono;
  sessaoRef: RefObject<SessaoMaos>;
  /** Executado antes da detecção (ex.: atualizar a orientação da cabeça no Cardboard). */
  antes?: () => void;
}) {
  useFrame((_, delta) => {
    const s = sessaoRef.current;
    antes?.();
    s.quadros.push(performance.now());
    if (s.quadros.length > 30) s.quadros.shift();
    if (video.currentTime !== s.ultimoVideo && rastreador.enviar(video)) {
      s.ultimoVideo = video.currentTime;
    }
    s.interacao.simular(Math.min(delta, 0.05));
  });
  return null;
}
