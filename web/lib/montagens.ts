import type { V3 } from "./tipos";

/**
 * Conjuntos mecânicos para a vista explodida (cenário Oficina). Dados puros: a geometria é
 * desenhada em components/cena/Montagem.tsx e a posição de cada peça (para apontar) é
 * calculada aqui, igual ao desenho.
 *
 * Medidas em unidades da cena, relativas ao centro do conjunto. Engrenagens e eixos giram
 * em torno do eixo z. `explosao` é o deslocamento da peça com o conjunto totalmente aberto.
 */
export type TipoPeca = "caixa" | "engrenagem" | "eixo" | "rolamento" | "parafuso";

export interface Peca {
  id: string;
  nome: string;
  funcao: string;
  tipo: TipoPeca;
  pos: V3;
  explosao: V3;
  /** Raio do alvo para apontar. */
  raio: number;
  cor: string;
  /** caixa: [largura, altura, profundidade] · engrenagem: [raio, espessura] · eixo: [raio, comprimento] · rolamento: [raio] · parafuso: [raio, comprimento] */
  medidas: number[];
  dentes?: number;
  /** Fica translúcida para mostrar o mecanismo por dentro (carcaça e tampa). */
  translucida?: boolean;
  /** Gira quando o conjunto está montado (velocidade em voltas por segundo). */
  giro?: number;
}

export interface Montagem {
  nome: string;
  pecas: Peca[];
}

const parafuso = (n: number, x: number, z: number): Peca => ({
  id: `parafuso-${n}`, nome: "Parafuso", funcao: "Prende a tampa na carcaça. Sem ele, a vibração abriria o redutor.",
  tipo: "parafuso", pos: [x, 0.27, z], explosao: [0, 0.9, 0], raio: 0.07, cor: "#d4d4d8", medidas: [0.025, 0.14],
});

/** Relação de transmissão: 26 / 10 = 2,6. */
const GIRO_PINHAO = 0.5;

export const MONTAGENS: Record<string, Montagem> = {
  redutor: {
    nome: "Redutor de engrenagens",
    pecas: [
      {
        id: "carcaca", nome: "Carcaça", funcao: "Caixa que segura as peças no lugar e guarda o óleo que lubrifica as engrenagens.",
        tipo: "caixa", pos: [0, -0.12, 0], explosao: [0, -0.5, 0], raio: 0.45, cor: "#64748b", medidas: [1.0, 0.42, 0.62], translucida: true,
      },
      {
        id: "tampa", nome: "Tampa", funcao: "Fecha a carcaça. Pode ser aberta para inspecionar e trocar o óleo.",
        tipo: "caixa", pos: [0, 0.24, 0], explosao: [0, 0.6, 0], raio: 0.4, cor: "#94a3b8", medidas: [1.0, 0.07, 0.62], translucida: true,
      },
      parafuso(1, -0.44, -0.25),
      parafuso(2, 0.44, -0.25),
      parafuso(3, -0.44, 0.25),
      parafuso(4, 0.44, 0.25),
      {
        id: "pinhao", nome: "Pinhão", funcao: "Engrenagem pequena, de 10 dentes, ligada ao motor. Gira 2,6 vezes mais rápido que a coroa.",
        tipo: "engrenagem", pos: [-0.25, 0, 0], explosao: [-0.15, 0.3, 0.5], raio: 0.15, cor: "#f59e0b", medidas: [0.12, 0.1], dentes: 10,
        giro: GIRO_PINHAO,
      },
      {
        id: "coroa", nome: "Coroa", funcao: "Engrenagem grande, de 26 dentes. Gira mais devagar, mas com 2,6 vezes mais força: essa é a redução.",
        tipo: "engrenagem", pos: [0.17, 0, 0], explosao: [0.2, 0.3, 0.5], raio: 0.32, cor: "#38bdf8", medidas: [0.3, 0.1], dentes: 26,
        giro: -GIRO_PINHAO * (10 / 26),
      },
      {
        id: "eixo-entrada", nome: "Eixo de entrada", funcao: "Recebe o giro rápido do motor e o leva até o pinhão.",
        tipo: "eixo", pos: [-0.25, 0, 0.05], explosao: [-0.4, 0.3, 1.0], raio: 0.12, cor: "#e5e7eb", medidas: [0.03, 0.8], giro: GIRO_PINHAO,
      },
      {
        id: "eixo-saida", nome: "Eixo de saída", funcao: "Leva o giro já reduzido, com mais força, até a máquina.",
        tipo: "eixo", pos: [0.17, 0, 0.05], explosao: [0.5, 0.3, 1.0], raio: 0.12, cor: "#e5e7eb", medidas: [0.035, 0.8], giro: -GIRO_PINHAO * (10 / 26),
      },
      {
        id: "rolamento-1", nome: "Rolamento", funcao: "Deixa o eixo girar com pouco atrito, apoiado na carcaça.",
        tipo: "rolamento", pos: [-0.25, 0, -0.28], explosao: [-0.4, 0.3, -0.55], raio: 0.1, cor: "#a1a1aa", medidas: [0.07],
      },
      {
        id: "rolamento-2", nome: "Rolamento", funcao: "Deixa o eixo girar com pouco atrito, apoiado na carcaça.",
        tipo: "rolamento", pos: [0.17, 0, -0.28], explosao: [0.5, 0.3, -0.55], raio: 0.1, cor: "#a1a1aa", medidas: [0.08],
      },
    ],
  },
};

/** A partir desta abertura as peças podem ser apontadas uma a uma. */
export const ABERTURA_PARA_PECAS = 0.3;

/** Gira um vetor como `Object3D.rotation.set(x, y, z)` (Euler XYZ: v' = Rx·Ry·Rz·v). */
export function girarEuler(v: V3, x: number, y: number, z: number): V3 {
  let [a, b, c] = v;
  // Rz
  [a, b] = [a * Math.cos(z) - b * Math.sin(z), a * Math.sin(z) + b * Math.cos(z)];
  // Ry
  [a, c] = [a * Math.cos(y) + c * Math.sin(y), -a * Math.sin(y) + c * Math.cos(y)];
  // Rx
  [b, c] = [b * Math.cos(x) - c * Math.sin(x), b * Math.sin(x) + c * Math.cos(x)];
  return [a, b, c];
}

/** Deslocamento local da peça para uma abertura (0 = montado, 1 = aberto). */
export function deslocamentoPeca(p: Peca, abertura: number): V3 {
  return [p.pos[0] + p.explosao[0] * abertura, p.pos[1] + p.explosao[1] * abertura, p.pos[2] + p.explosao[2] * abertura];
}

/** Posição da peça na cena, dado o objeto (posição, giro e escala) — igual ao desenho. */
export function posicaoPeca(
  obj: { pos: V3; rot: number; rotY: number; escala: number; explosao: number },
  p: Peca,
): V3 {
  const local = deslocamentoPeca(p, obj.explosao).map((v) => v * obj.escala) as V3;
  const [x, y, z] = girarEuler(local, 0, obj.rotY, obj.rot);
  return [obj.pos[0] + x, obj.pos[1] + y, obj.pos[2] + z];
}
