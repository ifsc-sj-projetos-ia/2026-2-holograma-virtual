"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";

import { carregarClassificadorMLP, classificadorRegra, type Classificador } from "@/lib/classificador";
import { RastreadorAssincrono, type ModoRastreamento } from "@/lib/rastreadorAssincrono";
import { fpsRecente, processarDeteccao, type SessaoMaos } from "@/lib/sessaoMaos";
import type { Gesto } from "@/lib/tipos";

export interface Hud {
  fps: number;
  msDeteccao: number;
  hzDeteccao: number;
  msAtraso: number;
  maos: { id: string; gesto: Gesto; confianca: number; segurando: string | null }[];
  escalando: string | null;
  progressoReinicio: number;
}

/**
 * Detector de mãos + classificador de gestos, ligados a uma sessão de interação.
 * Padrões: modo direto, GPU, MLP treinado (com troca para regras), sem suavização.
 */
export function useRastreador(sessaoRef: RefObject<SessaoMaos>) {
  const [rastreador, setRastreador] = useState<RastreadorAssincrono | null>(null);
  const [mlp, setMlp] = useState<Classificador | null>(null);
  const [usarMlp, setUsarMlp] = useState(true);
  const [modo, setModo] = useState<ModoRastreamento>("principal");
  const [delegate, setDelegate] = useState<"GPU" | "CPU">("GPU");
  const [suavizar, setSuavizarEstado] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const rastreadorRef = useRef<RastreadorAssincrono | null>(null);

  const classificador = useMemo(() => (usarMlp && mlp ? mlp : classificadorRegra()), [usarMlp, mlp]);
  // As detecções chegam por callback (fora do React): o callback lê o classificador atual daqui.
  const classificadorRef = useRef(classificador);
  useEffect(() => {
    classificadorRef.current = classificador;
  }, [classificador]);

  useEffect(() => {
    carregarClassificadorMLP().then((c) => c && setMlp(c));
    return () => rastreadorRef.current?.encerrar();
  }, []);

  // Painel: lê as métricas 4x por segundo (sem re-renderizar a cada quadro).
  useEffect(() => {
    if (!rastreador) return;
    const id = setInterval(() => {
      const s = sessaoRef.current;
      setHud({
        fps: fpsRecente(s.quadros),
        msDeteccao: rastreador.msDeteccao,
        hzDeteccao: rastreador.hz,
        msAtraso: rastreador.msAtraso,
        maos: s.maos.map((m) => ({ id: m.id, gesto: m.gesto, confianca: m.confianca, segurando: m.segurando })),
        escalando: s.interacao.escalando?.objeto ?? null,
        progressoReinicio: s.interacao.progressoReinicio,
      });
    }, 250);
    return () => clearInterval(id);
  }, [rastreador, sessaoRef]);

  /** `modoInicial`: "principal" (PC/Cardboard) ou "worker" (AR: a detecção não pode travar o quadro do XR). */
  const iniciar = useCallback(async (modoInicial: ModoRastreamento = "principal") => {
    const r = new RastreadorAssincrono((res) => processarDeteccao(sessaoRef.current, res, classificadorRef.current));
    await r.iniciar("GPU", 2, modoInicial);
    sessaoRef.current.modo = r.modo;
    rastreadorRef.current = r;
    setDelegate(r.delegate);
    setModo(r.modo);
    setRastreador(r);
  }, [sessaoRef]);

  const reconfigurar = useCallback(async (novoDelegate: "GPU" | "CPU", novoModo: ModoRastreamento) => {
    const r = rastreadorRef.current;
    if (!r) return;
    setTrocando(true);
    try {
      await r.iniciar(novoDelegate, 2, novoModo);
      const s = sessaoRef.current;
      s.modo = r.modo;
      s.filtros.clear(); // o filtro de gesto muda de tamanho entre os modos
      setDelegate(r.delegate);
      setModo(r.modo);
    } finally {
      setTrocando(false);
    }
  }, [sessaoRef]);

  const setSuavizar = useCallback((v: boolean) => {
    sessaoRef.current.suavizar = v;
    sessaoRef.current.suavizadores.clear();
    setSuavizarEstado(v);
  }, [sessaoRef]);

  return {
    rastreador, iniciar, reconfigurar, trocando, hud,
    classificador, temMlp: !!mlp, usarMlp, setUsarMlp,
    modo, delegate, suavizar, setSuavizar,
  };
}
