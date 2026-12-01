import { classificarMLP, validarModelo, type ModeloMLP } from "./mlp";
import { features2d } from "./normalizacao";
import { classificarPorRegra } from "./regras";
import type { Gesto, PontoMao } from "./tipos";

export type FonteGesto = "mlp" | "regra";

export interface Classificador {
  fonte: FonteGesto;
  modelo: ModeloMLP | null;
  classificar(pontos: readonly PontoMao[], largura: number, altura: number): { gesto: Gesto; confianca: number };
}

/** Classificador por regras (baseline). */
export function classificadorRegra(): Classificador {
  return {
    fonte: "regra",
    modelo: null,
    classificar(pontos, largura, altura) {
      const f = features2d(pontos, largura, altura);
      return f ? classificarPorRegra(f) : { gesto: "OUTRO", confianca: 0 };
    },
  };
}

/** Carrega o MLP treinado (public/modelo_gestos.json). Sem o arquivo, devolve null. */
export async function carregarClassificadorMLP(url = "/modelo_gestos.json"): Promise<Classificador | null> {
  try {
    const resp = await fetch(url, { cache: "no-cache" });
    if (!resp.ok) return null;
    const modelo = (await resp.json()) as ModeloMLP;
    validarModelo(modelo);
    return {
      fonte: "mlp",
      modelo,
      classificar(pontos, largura, altura) {
        const f = features2d(pontos, largura, altura);
        return f ? classificarMLP(modelo, f) : { gesto: "OUTRO", confianca: 0 };
      },
    };
  } catch (erro) {
    console.warn("Modelo de gestos indisponível; usando regras.", erro);
    return null;
  }
}
