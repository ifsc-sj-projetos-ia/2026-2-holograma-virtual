import type { HandLandmarker, HandLandmarkerResult } from "@mediapipe/tasks-vision";

export const CAMINHO_WASM = "/mediapipe/wasm";
export const CAMINHO_MODELO = "/mediapipe/hand_landmarker.task";

/**
 * Cria o detector de mãos do MediaPipe (até 2 mãos), tentando GPU e caindo para CPU.
 * Roda 100% no navegador: nenhuma imagem sai do computador.
 */
export async function criarRastreador(
  numMaos = 2,
  preferido: "GPU" | "CPU" = "GPU",
): Promise<{ detector: HandLandmarker; delegate: "GPU" | "CPU" }> {
  const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(CAMINHO_WASM);
  const ordem: ("GPU" | "CPU")[] = preferido === "GPU" ? ["GPU", "CPU"] : ["CPU"];
  for (const delegate of ordem) {
    try {
      const detector = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: CAMINHO_MODELO, delegate },
        runningMode: "VIDEO",
        numHands: numMaos,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      return { detector, delegate };
    } catch (erro) {
      if (delegate === "CPU") throw erro;
      console.warn("GPU indisponível para o MediaPipe, usando CPU", erro);
    }
  }
  throw new Error("inalcançável");
}

export type ResultadoMaos = HandLandmarkerResult;

/** Abre a webcam. `frontal` = câmera de selfie (PC); senão a traseira. */
export async function abrirCamera(video: HTMLVideoElement, frontal: boolean, deviceId?: string): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } }
      : { facingMode: frontal ? "user" : "environment", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } },
  });
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  return stream;
}

/** Câmeras de vídeo disponíveis. Os nomes (`label`) só vêm depois da permissão. */
export async function listarCameras(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const todos = await navigator.mediaDevices.enumerateDevices();
  return todos.filter((d) => d.kind === "videoinput");
}

/** Lembra a câmera escolhida neste navegador (a falta de armazenamento não quebra o app). */
export function salvarCamera(id: string, chave = "holograma.camera"): void {
  try {
    localStorage.setItem(chave, id);
  } catch {
    /* modo privado ou armazenamento bloqueado */
  }
}

export function lerCameraSalva(chave = "holograma.camera"): string {
  try {
    return localStorage.getItem(chave) ?? "";
  } catch {
    return "";
  }
}
