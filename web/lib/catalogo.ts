import { LIMITES_PADRAO, type Limites } from "./fisica";
import type { DefinicaoObjeto } from "./interacao";

/**
 * Objetos da cena: modelos 3D prontos, licença CC0 (Kenney — ver web/CREDITOS.md).
 * O tamanho de cada modelo é medido ao carregar e ajustado ao `raio` (diâmetro = 2 × raio);
 * `escalaModelo` é um ajuste fino opcional sobre isso.
 */
export const CATALOGO: DefinicaoObjeto[] = [
  { id: "moeda", forma: "cilindro", cor: "#facc15", pos: [-1.3, 0.6, 0], raio: 0.35, modelo: "/modelos/moeda/moeda.glb" },
  { id: "troféu", forma: "cone", cor: "#fbbf24", pos: [0, 0.9, 0], raio: 0.38, modelo: "/modelos/trofeu/trofeu.glb" },
  { id: "caminhão", forma: "cubo", cor: "#ef4444", pos: [1.3, 0.6, 0], raio: 0.42, modelo: "/modelos/caminhao/caminhao.glb", escalaModelo: 1.1 },
];

/** Paredes da piscina de bolinhas (as bolinhas quicam nelas). */
export const LIMITES_PISCINA: Limites = { ...LIMITES_PADRAO, xMin: -1.9, xMax: 1.9, zMin: -1.3, zMax: 0.9 };

const CORES_BOLINHAS = ["#ef4444", "#facc15", "#22c55e", "#3b82f6", "#f97316", "#a855f7"];

/** Bolinhas em grade, soltas de alturas um pouco diferentes (sorteio fixo: a cena é sempre igual). */
export function bolinhas(n = 90, raio = 0.13): DefinicaoObjeto[] {
  let semente = 7;
  const aleatorio = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  const passo = raio * 2.1;
  const lim = LIMITES_PISCINA;
  const colunas = Math.floor((lim.xMax - lim.xMin - 2 * raio) / passo) + 1;
  const linhas = Math.floor((lim.zMax - lim.zMin - 2 * raio) / passo) + 1;
  return Array.from({ length: n }, (_, k) => {
    const camada = Math.floor(k / (colunas * linhas));
    const resto = k % (colunas * linhas);
    const x = lim.xMin + raio + (resto % colunas) * passo + (aleatorio() - 0.5) * 0.02;
    const z = lim.zMin + raio + Math.floor(resto / colunas) * passo + (aleatorio() - 0.5) * 0.02;
    const y = lim.chao + raio + camada * passo + aleatorio() * 0.4;
    return { id: `bolinha-${k}`, forma: "esfera" as const, cor: CORES_BOLINHAS[k % CORES_BOLINHAS.length], pos: [x, y, z], raio };
  });
}

export type IdCenario = "objetos" | "piscina";

export const CENARIOS: Record<IdCenario, { nome: string; objetos: DefinicaoObjeto[]; limites: Limites }> = {
  objetos: { nome: "objetos 3D", objetos: CATALOGO, limites: LIMITES_PADRAO },
  piscina: { nome: "piscina de bolinhas", objetos: [...bolinhas(), CATALOGO[1]], limites: LIMITES_PISCINA },
};
