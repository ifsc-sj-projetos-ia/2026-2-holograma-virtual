import type { DefinicaoObjeto } from "./interacao";

/**
 * Objetos da cena: modelos 3D prontos, licença CC0 (Kenney — ver web/CREDITOS.md).
 * O tamanho de cada modelo é medido ao carregar e ajustado ao `raio` (diâmetro = 2 × raio);
 * `escalaModelo` é um ajuste fino opcional sobre isso.
 * `forma` é a reserva exibida enquanto o modelo carrega ou se ele falhar.
 */
export const CATALOGO: DefinicaoObjeto[] = [
  { id: "moeda", forma: "cilindro", cor: "#facc15", pos: [-1.3, 0.6, 0], raio: 0.35, modelo: "/modelos/moeda/moeda.glb" },
  { id: "troféu", forma: "cone", cor: "#fbbf24", pos: [0, 0.9, 0], raio: 0.38, modelo: "/modelos/trofeu/trofeu.glb" },
  { id: "caminhão", forma: "cubo", cor: "#ef4444", pos: [1.3, 0.6, 0], raio: 0.42, modelo: "/modelos/caminhao/caminhao.glb", escalaModelo: 1.1 },
];
