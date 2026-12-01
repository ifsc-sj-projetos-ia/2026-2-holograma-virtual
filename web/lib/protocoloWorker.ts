import type { PontoMao } from "./tipos";

export interface MaoDetectada {
  lado: string; // "Left" | "Right" segundo o MediaPipe
  pontos: PontoMao[];
  /** Forma real da mão em metros, em torno do centro dela (worldLandmarks do MediaPipe). */
  mundo?: PontoMao[];
}

export type MensagemParaWorker =
  | { tipo: "iniciar"; delegate: "GPU" | "CPU"; numMaos: number }
  | { tipo: "quadro"; bitmap: ImageBitmap; t: number };


export type MensagemDoWorker =
  | { tipo: "pronto"; delegate: "GPU" | "CPU" }
  | { tipo: "erro"; mensagem: string }
  | { tipo: "resultado"; maos: MaoDetectada[]; t: number; ms: number; largura: number; altura: number };
