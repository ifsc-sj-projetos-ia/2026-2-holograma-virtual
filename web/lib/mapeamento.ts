import { MEDIO_MCP, PULSO, type PontoMao, type V3 } from "./tipos";

/**
 * Converte a mão (coordenadas da imagem) em posição no mundo 3D.
 *
 * - x, y: a mão ocupa um "palco" de `largura x altura` unidades centrado na câmera virtual.
 *   Com `espelhar`, a imagem é espelhada (webcam frontal: mover a mão para a direita move
 *   o cursor para a direita).
 * - z (profundidade): uma câmera só não mede distância, então ela é estimada pelo tamanho
 *   aparente da mão.
 *   - `espelho` (padrão no PC): aproximar a mão da câmera traz o cursor para perto de você,
 *     como num espelho.
 *   - `empurrar`: aproximar a mão da câmera ENTRA na cena (testado e achado menos intuitivo).
 */
export type ModoProfundidade = "empurrar" | "espelho";

export interface ConfigMapeamento {
  largura: number;
  altura: number;
  centroY: number;
  espelhar: boolean;
  profundidade: ModoProfundidade;
  tamanhoReferencia: number; // tamanho pulso→MCP médio (fração da altura) na distância "neutra"
  ganhoZ: number;
  zMin: number; // mais longe de você (fundo da cena)
  zMax: number; // mais perto de você
}

export const MAPEAMENTO_PC: ConfigMapeamento = {
  largura: 5.2,
  altura: 3.4,
  centroY: 0.4,
  espelhar: true,
  profundidade: "espelho",
  tamanhoReferencia: 0.11,
  ganhoZ: 12,
  zMin: -1.6,
  zMax: 1.2,
};

/**
 * Cardboard: câmera traseira, em primeira pessoa. Sem espelhar (a imagem já corresponde ao
 * que você vê). A mão fica mais perto da câmera (20–50 cm), então aparece maior.
 * Profundidade "espelho": mão perto do rosto = perto de você; braço esticado = mais fundo.
 */
export const MAPEAMENTO_CARDBOARD: ConfigMapeamento = {
  ...MAPEAMENTO_PC,
  espelhar: false,
  profundidade: "espelho",
  tamanhoReferencia: 0.16,
  ganhoZ: 9,
};

/** Tamanho da mão: distância pulso → base do dedo médio, como fração da altura da imagem. */
export function tamanhoMao(p: readonly PontoMao[], aspecto: number): number {
  return Math.hypot((p[MEDIO_MCP].x - p[PULSO].x) * aspecto, p[MEDIO_MCP].y - p[PULSO].y);
}

export function pontoParaMundo(pt: PontoMao, z: number, cfg: ConfigMapeamento): V3 {
  const x = cfg.espelhar ? 1 - pt.x : pt.x;
  return [(x - 0.5) * cfg.largura, (0.5 - pt.y) * cfg.altura + cfg.centroY, z];
}

/** Sinal da profundidade: +1 no modo espelho, -1 no modo empurrar. */
export function sinalProfundidade(cfg: ConfigMapeamento): number {
  return cfg.profundidade === "espelho" ? 1 : -1;
}

export function profundidade(p: readonly PontoMao[], aspecto: number, cfg: ConfigMapeamento): number {
  const z = sinalProfundidade(cfg) * (tamanhoMao(p, aspecto) - cfg.tamanhoReferencia) * cfg.ganhoZ;
  return Math.min(cfg.zMax, Math.max(cfg.zMin, z));
}

/** Ponto de "pegada" da mão: centro da palma (média do pulso e das bases dos dedos). */
export function centroPegada(p: readonly PontoMao[]): PontoMao {
  const idx = [0, 5, 9, 13, 17];
  return {
    x: idx.reduce((s, i) => s + p[i].x, 0) / idx.length,
    y: idx.reduce((s, i) => s + p[i].y, 0) / idx.length,
  };
}

/** Ponto da pinça: meio do caminho entre as pontas do polegar e do indicador. */
export function centroPinca(p: readonly PontoMao[]): PontoMao {
  return { x: (p[4].x + p[8].x) / 2, y: (p[4].y + p[8].y) / 2 };
}

/** Ângulo da mão no plano da imagem (pulso → dedo médio), em radianos; 0 = mão em pé. */
export function anguloMao(p: readonly PontoMao[], aspecto: number, espelhar: boolean): number {
  let dx = (p[MEDIO_MCP].x - p[PULSO].x) * aspecto;
  const dy = p[MEDIO_MCP].y - p[PULSO].y;
  if (espelhar) dx = -dx;
  return Math.atan2(-dx, -dy);
}

/**
 * Giro do antebraço ("girar a maçaneta"), em radianos: ângulo da linha dos nós dos dedos
 * (base do indicador → base do mínimo) no plano horizontal x–z, usando a profundidade
 * relativa que o MediaPipe dá a cada ponto. O giro no plano da imagem é `anguloMao`.
 */
export function giroMao(p: readonly PontoMao[], aspecto: number, espelhar: boolean): number {
  let dx = (p[17].x - p[5].x) * aspecto;
  const dz = ((p[17].z ?? 0) - (p[5].z ?? 0)) * aspecto;
  if (espelhar) dx = -dx;
  return Math.atan2(dz, dx);
}
