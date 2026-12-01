import { VERSAO_FEATURES } from "./normalizacao";
import { GESTOS, type Gesto } from "./tipos";

/**
 * Rede MLP exportada do scikit-learn (src/holograma/exportar.py).
 * camadas[i].pesos tem formato [entradas][saídas], igual a `coefs_` do scikit-learn.
 */
export interface ModeloMLP {
  versao_features: string;
  classes: Gesto[];
  media: number[];
  escala: number[];
  camadas: { pesos: number[][]; vies: number[]; ativacao: "relu" | "softmax" }[];
  metricas?: Record<string, number>;
}

export function validarModelo(m: ModeloMLP): void {
  if (m.versao_features !== VERSAO_FEATURES) {
    throw new Error(`modelo usa features ${m.versao_features}, app usa ${VERSAO_FEATURES}`);
  }
  if (!m.classes.every((c) => (GESTOS as readonly string[]).includes(c))) {
    throw new Error(`classes desconhecidas: ${m.classes.join(",")}`);
  }
}

/** Probabilidade de cada classe (na ordem de `modelo.classes`). */
export function preverMLP(modelo: ModeloMLP, x: ArrayLike<number>): number[] {
  let a = Array.from(x, (v, i) => (v - modelo.media[i]) / modelo.escala[i]);
  for (const camada of modelo.camadas) {
    const saidas = camada.vies.slice();
    for (let i = 0; i < a.length; i++) {
      const ai = a[i];
      if (ai === 0) continue;
      const linha = camada.pesos[i];
      for (let j = 0; j < saidas.length; j++) saidas[j] += ai * linha[j];
    }
    if (camada.ativacao === "relu") {
      a = saidas.map((v) => (v > 0 ? v : 0));
    } else {
      const max = Math.max(...saidas);
      const exp = saidas.map((v) => Math.exp(v - max));
      const soma = exp.reduce((s, v) => s + v, 0);
      a = exp.map((v) => v / soma);
    }
  }
  return a;
}

export function classificarMLP(modelo: ModeloMLP, x: ArrayLike<number>): { gesto: Gesto; confianca: number } {
  const p = preverMLP(modelo, x);
  let melhor = 0;
  for (let i = 1; i < p.length; i++) if (p[i] > p[melhor]) melhor = i;
  return { gesto: modelo.classes[melhor], confianca: p[melhor] };
}
