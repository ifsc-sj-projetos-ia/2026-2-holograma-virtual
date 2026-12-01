"use client";

import { useCallback, useEffect, useState } from "react";

import { abrirCamera, lerCameraSalva, listarCameras, salvarCamera } from "@/lib/rastreador";

export interface Zoom {
  /** "nativo": a câmera aceita zoom (inclusive < 1 em alguns Androids); "digital": recorte da imagem. */
  tipo: "nativo" | "digital";
  min: number;
  max: number;
  passo: number;
  valor: number;
}

type CapacidadesComZoom = MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number } };

/**
 * Câmera compartilhada pelas páginas: lista os dispositivos, abre/troca a câmera,
 * lembra a escolha e expõe o zoom (nativo quando o aparelho permite, digital caso contrário).
 *
 * @param frontal câmera de selfie (PC) ou traseira (Cardboard), quando nenhuma foi escolhida
 * @param chave   chave do localStorage (cada modo lembra a sua câmera)
 * @param chaveReserva chave usada quando este modo ainda não tem câmera salva
 */
export function useCamera(frontal: boolean, chave: string, chaveReserva?: string) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  // Sem escolha salva para este modo, usa a de outro modo (ex.: a webcam já escolhida no PC).
  const [cameraId, setCameraId] = useState<string>(
    () => lerCameraSalva(chave) || (chaveReserva ? lerCameraSalva(chaveReserva) : ""),
  );
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    const listar = async () => setCameras(await listarCameras());
    listar();
    navigator.mediaDevices?.addEventListener("devicechange", listar);
    return () => navigator.mediaDevices?.removeEventListener("devicechange", listar);
  }, []);

  // Desliga a câmera ao trocar de stream ou ao sair da página.
  useEffect(() => () => stream?.getTracks().forEach((tr) => tr.stop()), [stream]);

  /** Abre a câmera escolhida (ou a padrão). Lança erro se a permissão for negada. */
  const ligar = useCallback(async (id: string = cameraId) => {
    if (!video) throw new Error("vídeo ainda não está pronto");
    stream?.getTracks().forEach((tr) => tr.stop());
    const novo = await abrirCamera(video, frontal, id || undefined);
    setStream(novo);
    const track = novo.getVideoTracks()[0];
    const real = track?.getSettings().deviceId ?? id;
    setCameraId(real);
    salvarCamera(real, chave);
    const caps = track?.getCapabilities?.() as CapacidadesComZoom | undefined;
    const z = caps?.zoom;
    setZoom(z && z.max > z.min
      ? { tipo: "nativo", min: z.min, max: z.max, passo: z.step ?? 0.1, valor: (track.getSettings() as { zoom?: number }).zoom ?? 1 }
      : { tipo: "digital", min: 1, max: 3, passo: 0.1, valor: 1 });
    setCameras(await listarCameras());
    return novo;
  }, [video, frontal, cameraId, chave, stream]);

  const trocar = useCallback(async (id: string) => {
    setCameraId(id);
    salvarCamera(id, chave);
    if (stream) await ligar(id);
  }, [stream, ligar, chave]);

  const aplicarZoom = useCallback(async (valor: number) => {
    if (!zoom) return;
    if (zoom.tipo === "nativo") {
      const track = stream?.getVideoTracks()[0];
      await track?.applyConstraints({ advanced: [{ zoom: valor } as MediaTrackConstraintSet] });
    }
    setZoom({ ...zoom, valor });
  }, [zoom, stream]);

  // `stream` também serve para exibir a mesma câmera em mais de um <video> (tela dividida).
  return { video, setVideo, cameras, cameraId, ligar, trocar, ligada: !!stream, zoom, aplicarZoom, stream };
}
