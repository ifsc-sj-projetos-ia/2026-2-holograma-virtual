/// <reference lib="webworker" />
/**
 * Web Worker com o MediaPipe Hand Landmarker.
 * Tira a detecção das mãos (a parte mais pesada) da thread principal, para a cena 3D
 * continuar fluida mesmo quando a detecção leva dezenas de milissegundos.
 *
 * Protocolo (ver lib/rastreadorAssincrono.ts):
 *   → { tipo: "iniciar", delegate, numMaos }   ← { tipo: "pronto", delegate } | { tipo: "erro", mensagem }
 *   → { tipo: "quadro", bitmap, t }            ← { tipo: "resultado", maos, t, ms }
 */
import type { HandLandmarker } from "@mediapipe/tasks-vision";

import type { MensagemParaWorker, MaoDetectada } from "./protocoloWorker";

declare const self: DedicatedWorkerGlobalScope;

let detector: HandLandmarker | null = null;
let ultimoT = -1;

async function iniciar(preferido: "GPU" | "CPU", numMaos: number) {
  const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
  const base = `${self.location.origin}/mediapipe`;
  // O bundler (Turbopack) entrega este worker no formato clássico, e dentro de workers o
  // MediaPipe carrega o runtime com importScripts: por isso o carregador NÃO-módulo (false).
  const fileset = await FilesetResolver.forVisionTasks(`${base}/wasm`, false);
  const ordem: ("GPU" | "CPU")[] = preferido === "GPU" ? ["GPU", "CPU"] : ["CPU"];
  let ultimoErro: unknown;
  for (const delegate of ordem) {
    try {
      detector = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: `${base}/hand_landmarker.task`, delegate },
        // GPU dentro de um worker precisa de um OffscreenCanvas com WebGL2.
        canvas: delegate === "GPU" ? new OffscreenCanvas(1, 1) : undefined,
        runningMode: "VIDEO",
        numHands: numMaos,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      self.postMessage({ tipo: "pronto", delegate });
      return;
    } catch (erro) {
      ultimoErro = erro;
    }
  }
  self.postMessage({ tipo: "erro", mensagem: String(ultimoErro) });
}

function detectar(bitmap: ImageBitmap, t: number) {
  if (!detector) {
    bitmap.close();
    return;
  }
  // O modo VIDEO exige timestamps estritamente crescentes.
  const ts = Math.max(t, ultimoT + 1);
  ultimoT = ts;
  const inicio = performance.now();
  const res = detector.detectForVideo(bitmap, ts);
  const ms = performance.now() - inicio;
  const maos: MaoDetectada[] = res.landmarks.map((pts, i) => ({
    lado: res.handedness[i]?.[0]?.categoryName ?? `m${i}`,
    pontos: pts.map((p) => ({ x: p.x, y: p.y, z: p.z })),
    mundo: res.worldLandmarks[i]?.map((p) => ({ x: p.x, y: p.y, z: p.z })),
  }));
  self.postMessage({ tipo: "resultado", maos, t, ms, largura: bitmap.width, altura: bitmap.height });
  bitmap.close();
}

self.onmessage = (e: MessageEvent<MensagemParaWorker>) => {
  const msg = e.data;
  if (msg.tipo === "iniciar") {
    iniciar(msg.delegate, msg.numMaos).catch((erro) => self.postMessage({ tipo: "erro", mensagem: String(erro) }));
  } else if (msg.tipo === "quadro") {
    try {
      detectar(msg.bitmap, msg.t);
    } catch (erro) {
      self.postMessage({ tipo: "erro", mensagem: String(erro) });
    }
  }
};
