import type { HandLandmarker } from "@mediapipe/tasks-vision";

import type { MaoDetectada, MensagemDoWorker } from "./protocoloWorker";
import { criarRastreador } from "./rastreador";

export interface ResultadoDeteccao {
  maos: MaoDetectada[];
  t: number;        // instante do quadro (ms, performance.now)
  ms: number;       // tempo da detecção
  largura: number;
  altura: number;
}

/** Largura máxima do quadro enviado ao detector (o modelo trabalha em ~224 px de qualquer forma). */
const LARGURA_MAX = 480;

export type ModoRastreamento = "principal" | "worker";

/**
 * Detecta mãos em um de dois modos:
 *
 * - "principal" (PADRÃO, "direto"): detecção síncrona na thread principal, a cada quadro novo
 *   da câmera. A mão aparece exatamente onde foi detectada, com o menor atraso possível; o
 *   FPS da cena fica limitado pela detecção (~15–25 no PC de desenvolvimento). Foi o modo
 *   preferido no teste de uso.
 * - "worker" ("fluido"): MediaPipe num Web Worker; a cena roda a 60 FPS e a mão é
 *   prevista entre detecções. Mais FPS, porém no teste de uso pareceu menos "real-time".
 *
 * No modo worker:
 * - Sem fila: um quadro só é enviado quando o anterior terminou, então a detecção nunca
 *   fica atrasada em relação à câmera; ela apenas roda no ritmo que o aparelho consegue.
 * - Se o worker falhar, cai para a detecção na thread principal (mais lenta, mas funciona).
 */
export class RastreadorAssincrono {
  modo: ModoRastreamento = "principal";
  delegate: "GPU" | "CPU" = "GPU";
  ocupado = false;
  msDeteccao = 0;
  /** Atraso total: do quadro capturado até o resultado chegar na thread principal (ms). */
  msAtraso = 0;
  private worker: Worker | null = null;
  private detectorPrincipal: HandLandmarker | null = null;
  private deteccoes: number[] = [];

  constructor(private aoDetectar: (r: ResultadoDeteccao) => void) {}

  /** Detecções por segundo (média recente). */
  get hz(): number {
    const d = this.deteccoes;
    return d.length > 1 ? (1000 * (d.length - 1)) / (d[d.length - 1] - d[0]) : 0;
  }

  async iniciar(delegate: "GPU" | "CPU" = "GPU", numMaos = 2, modo: ModoRastreamento = "principal"): Promise<void> {
    this.encerrar();
    this.deteccoes = [];
    this.msDeteccao = 0;
    this.msAtraso = 0;
    if (modo === "worker") {
      try {
        await this.iniciarWorker(delegate, numMaos);
        this.modo = "worker";
        return;
      } catch (erro) {
        console.warn("Worker do MediaPipe indisponível; detectando na thread principal.", erro);
        this.worker?.terminate();
        this.worker = null;
      }
    }
    const r = await criarRastreador(numMaos, delegate);
    this.detectorPrincipal = r.detector;
    this.delegate = r.delegate;
    this.modo = "principal";
  }

  private iniciarWorker(delegate: "GPU" | "CPU", numMaos: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const w = new Worker(new URL("./maos.worker.ts", import.meta.url), { type: "module" });
      this.worker = w;
      const limite = setTimeout(() => reject(new Error("worker não respondeu")), 20000);
      w.onerror = (e) => {
        clearTimeout(limite);
        reject(new Error(e.message || "erro no worker"));
      };
      w.onmessage = (e: MessageEvent<MensagemDoWorker>) => {
        const msg = e.data;
        if (msg.tipo === "pronto") {
          clearTimeout(limite);
          this.delegate = msg.delegate;
          resolve();
        } else if (msg.tipo === "erro") {
          clearTimeout(limite);
          this.ocupado = false;
          reject(new Error(msg.mensagem));
        } else {
          this.ocupado = false;
          this.registrar(msg);
        }
      };
      w.postMessage({ tipo: "iniciar", delegate, numMaos });
    });
  }

  private registrar(r: ResultadoDeteccao) {
    this.msDeteccao = this.msDeteccao ? 0.85 * this.msDeteccao + 0.15 * r.ms : r.ms;
    const atraso = performance.now() - r.t;
    this.msAtraso = this.msAtraso ? 0.85 * this.msAtraso + 0.15 * atraso : atraso;
    this.deteccoes.push(performance.now());
    if (this.deteccoes.length > 20) this.deteccoes.shift();
    this.aoDetectar(r);
  }

  /** Envia o quadro atual do vídeo, se o detector estiver livre. Retorna se enviou. */
  enviar(video: HTMLVideoElement): boolean {
    if (this.ocupado || video.readyState < 2 || !video.videoWidth) return false;
    const t = performance.now();
    if (this.modo === "principal") {
      if (!this.detectorPrincipal) return false;
      const res = this.detectorPrincipal.detectForVideo(video, t);
      this.registrar({
        maos: res.landmarks.map((pts, i) => ({
          lado: res.handedness[i]?.[0]?.categoryName ?? `m${i}`, pontos: pts, mundo: res.worldLandmarks[i],
        })),
        t,
        ms: performance.now() - t,
        largura: video.videoWidth,
        altura: video.videoHeight,
      });
      return true;
    }
    if (!this.worker) return false;
    this.ocupado = true;
    const escala = Math.min(1, LARGURA_MAX / video.videoWidth);
    createImageBitmap(video, {
      resizeWidth: Math.round(video.videoWidth * escala),
      resizeHeight: Math.round(video.videoHeight * escala),
    })
      .then((bitmap) => this.worker?.postMessage({ tipo: "quadro", bitmap, t }, [bitmap]))
      .catch(() => {
        this.ocupado = false;
      });
    return true;
  }

  /**
   * Envia uma imagem já capturada (modo AR: a câmera do ARCore lida da GPU), se o detector
   * estiver livre. `t` identifica o quadro (o resultado volta com o mesmo `t`).
   */
  enviarImagem(imagem: ImageData, t: number): boolean {
    if (this.ocupado) return false;
    if (this.modo === "principal") {
      if (!this.detectorPrincipal) return false;
      const res = this.detectorPrincipal.detectForVideo(imagem, t);
      this.registrar({
        maos: res.landmarks.map((pts, i) => ({
          lado: res.handedness[i]?.[0]?.categoryName ?? `m${i}`, pontos: pts, mundo: res.worldLandmarks[i],
        })),
        t, ms: performance.now() - t, largura: imagem.width, altura: imagem.height,
      });
      return true;
    }
    if (!this.worker) return false;
    this.ocupado = true;
    createImageBitmap(imagem)
      .then((bitmap) => this.worker?.postMessage({ tipo: "quadro", bitmap, t }, [bitmap]))
      .catch(() => {
        this.ocupado = false;
      });
    return true;
  }

  encerrar(): void {
    this.worker?.terminate();
    this.worker = null;
    this.detectorPrincipal?.close();
    this.detectorPrincipal = null;
    this.ocupado = false;
  }
}
