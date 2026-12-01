"use client";

import { useState, type RefObject } from "react";

import { CENARIOS, type IdCenario } from "@/lib/catalogo";
import type { SessaoMaos } from "@/lib/sessaoMaos";

/** Cenário pedido na URL (`?cenario=espaco`), vindo dos cartões da página inicial. */
export function cenarioDaUrl(padrao: IdCenario = "objetos"): IdCenario {
  if (typeof window === "undefined") return padrao;
  const pedido = new URLSearchParams(window.location.search).get("cenario");
  return pedido && pedido in CENARIOS ? (pedido as IdCenario) : padrao;
}

/** Cenário atual e a troca (que também reinicia os objetos e a física da sessão). */
export function useCenario(sessaoRef: RefObject<SessaoMaos>, inicial: IdCenario) {
  const [id, setId] = useState<IdCenario>(inicial);
  function trocar(novo: IdCenario) {
    const c = CENARIOS[novo];
    sessaoRef.current.interacao.trocarCenario(c.objetos, c.limites, c.gravidade);
    setId(novo);
  }
  return { cenario: CENARIOS[id], trocar };
}
