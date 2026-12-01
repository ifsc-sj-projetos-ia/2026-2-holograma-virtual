"use client";

import { useEffect, type RefObject } from "react";

import { classificadorRegra } from "@/lib/classificador";
import { maoSintetica } from "@/lib/maoSintetica";
import { processarDeteccao, type SessaoMaos } from "@/lib/sessaoMaos";
import type { PontoMao } from "@/lib/tipos";

/**
 * SÓ EM DESENVOLVIMENTO, com `?emular=1`: expõe `window.__holograma` para injetar mãos
 * sintéticas (apontar, pinçar, abrir as duas mãos…) sem câmera, e testar os gestos no PC.
 */
export function useEmularMaos(sessaoRef: RefObject<SessaoMaos>) {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" || !new URLSearchParams(location.search).has("emular")) return;
    const regra = classificadorRegra();
    let t = performance.now();
    (window as unknown as { __holograma: unknown }).__holograma = {
      sessao: () => sessaoRef.current,
      maoSintetica,
      /** Injeta uma detecção (cada mão: lado e 21 pontos) avançando o relógio em `ms`. */
      injetar(maos: { lado: string; pontos: PontoMao[] }[], ms = 50) {
        t += ms;
        processarDeteccao(sessaoRef.current, { t, maos, ms: 0, largura: 640, altura: 480 }, regra);
      },
    };
  }, [sessaoRef]);
}
