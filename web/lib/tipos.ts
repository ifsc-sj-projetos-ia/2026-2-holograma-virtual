export type V3 = [number, number, number];

/** Um ponto da mão como o MediaPipe devolve: x, y em [0, 1] relativos à imagem; z relativo ao pulso. */
export interface PontoMao {
  x: number;
  y: number;
  z?: number;
}

export const GESTOS = ["ABERTA", "PUNHO", "PINCA", "APONTAR", "OUTRO"] as const;
export type Gesto = (typeof GESTOS)[number];

export const GESTOS_DE_SEGURAR: ReadonlySet<Gesto> = new Set(["PUNHO", "PINCA"]);

export const PULSO = 0;
export const POLEGAR_PONTA = 4;
export const INDICADOR_PONTA = 8;
export const MEDIO_MCP = 9;
export const MEDIO_PONTA = 12;
export const ANELAR_PONTA = 16;
export const MINIMO_PONTA = 20;
