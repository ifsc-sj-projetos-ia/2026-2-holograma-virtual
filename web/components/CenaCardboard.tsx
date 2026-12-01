"use client";

import { Canvas } from "@react-three/fiber";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { MAPEAMENTO_CARDBOARD } from "@/lib/mapeamento";
import { CENARIOS as CENARIOS_INICIAIS } from "@/lib/catalogo";
import { novaSessao, type SessaoMaos } from "@/lib/sessaoMaos";
import type { V3 } from "@/lib/tipos";
import CabecaEstereo, { type EstadoCabeca } from "./cena/CabecaEstereo";
import Cenario from "./cena/Cenario";
import CartaoInfo from "./cena/CartaoInfo";
import LaserMao from "./cena/LaserMao";
import Logica from "./cena/Logica";
import { desbloquearVoz } from "@/lib/voz";
import CalibrarPinca from "./CalibrarPinca";
import MaoVisual from "./cena/MaoVisual";
import Objetos from "./cena/Objetos";
import Piscina from "./cena/Piscina";
import { emTelaCheia, entrarModoImersivo, manterTelaLigada } from "@/lib/imersivo";
import { ControleZoom, PainelRastreamento, SeletorCamera } from "./Controles";
import SeletorCenario from "./SeletorCenario";
import { useCamera } from "./useCamera";
import { cenarioDaUrl, useCenario } from "./useCenario";
import { useRastreador } from "./useRastreador";
import styles from "./CenaCardboard.module.css";

const POSICAO_CABECA: V3 = [0, 0.6, 4.2];

type EventoOrientacao = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

/**
 * Modo Cardboard: câmera traseira do celular ao fundo (realidade aumentada por vídeo),
 * cena em tela dividida e giroscópio. Toque na tela para abrir/fechar as configurações.
 */
export default function CenaCardboard() {
  const [inicial] = useState(() => cenarioDaUrl());
  const sessaoRef = useRef<SessaoMaos>(novaSessao(MAPEAMENTO_CARDBOARD, CENARIOS_INICIAIS[inicial], POSICAO_CABECA));
  const { cenario, trocar: trocarCenario } = useCenario(sessaoRef, inicial);
  const cabecaRef = useRef<EstadoCabeca>({ leitura: null, alphaZero: 0 });
  const { video, setVideo, cameras, cameraId, ligar, trocar, ligada, zoom, aplicarZoom, stream } =
    useCamera(false, "holograma.cardboard.camera");
  const r = useRastreador(sessaoRef);
  const [estereo, setEstereo] = useState(true);
  const [painel, setPainel] = useState(false);
  const [giroscopio, setGiroscopio] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const liberarTela = useRef<(() => void) | null>(null);
  const [telaCheia, setTelaCheia] = useState(false);
  const [calibrando, setCalibrando] = useState(false);

  useEffect(() => {
    const aoMudar = () => setTelaCheia(emTelaCheia());
    document.addEventListener("fullscreenchange", aoMudar);
    return () => document.removeEventListener("fullscreenchange", aoMudar);
  }, []);


  useEffect(() => {
    const aoMudar = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      cabecaRef.current.leitura = { alpha: e.alpha, beta: e.beta, gamma: e.gamma };
      setGiroscopio(true);
    };
    window.addEventListener("deviceorientation", aoMudar);
    return () => window.removeEventListener("deviceorientation", aoMudar);
  }, []);

  async function iniciar() {
    setErro(null);
    // Tudo que exige o toque do usuário vem ANTES do primeiro await (ver lib/imersivo.ts).
    const imersivo = entrarModoImersivo();
    desbloquearVoz();
    // iPhone exige pedir permissão do giroscópio num toque; Android não.
    const Evento = (typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : undefined) as EventoOrientacao | undefined;
    const permissao = Evento?.requestPermission?.().catch(() => "denied");
    try {
      await Promise.all([imersivo, permissao, r.iniciar(), ligar()]);
      liberarTela.current = await manterTelaLigada();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  useEffect(() => () => liberarTela.current?.(), []);

  function recentralizar() {
    const leitura = cabecaRef.current.leitura;
    if (leitura) cabecaRef.current.alphaZero = leitura.alpha;
  }

  const iniciado = ligada && !!r.rastreador;
  const escalaDigital = zoom?.tipo === "digital" ? zoom.valor : 1;

  return (
    <div className={styles.raiz}>
      <div className={styles.fundo} data-estereo={estereo}>
        <video ref={setVideo} muted playsInline style={{ transform: `scale(${escalaDigital})` }} />
        {/* olho direito: o mesmo stream da câmera */}
        <video
          ref={(el) => {
            if (el && stream && el.srcObject !== stream) {
              el.srcObject = stream;
              el.play().catch(() => undefined);
            }
          }}
          muted
          playsInline
          style={{ transform: `scale(${escalaDigital})` }}
        />
      </div>

      <Canvas
        className={styles.canvas}
        gl={{ alpha: true, antialias: true }}
        camera={{ position: POSICAO_CABECA, fov: 55 }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0);
          gl.autoClear = false;
        }}
        onClick={() => iniciado && setPainel((v) => !v)}
      >
        <Cenario tipo="ar" />
        {cenario.id === "piscina" && <Piscina />}
        <Objetos key={cenario.id} objetos={cenario.objetos} sessaoRef={sessaoRef} />
        <MaoVisual indice={0} sessaoRef={sessaoRef} espessura={0.7} />
        <MaoVisual indice={1} sessaoRef={sessaoRef} espessura={0.7} />
        <LaserMao indice={0} sessaoRef={sessaoRef} />
        <LaserMao indice={1} sessaoRef={sessaoRef} />
        <CartaoInfo sessaoRef={sessaoRef} voz={cenario.voz} />
        <CabecaEstereo posicao={POSICAO_CABECA} cabecaRef={cabecaRef} sessaoRef={sessaoRef} estereo={estereo} />
        {iniciado && video && r.rastreador && <Logica video={video} rastreador={r.rastreador} sessaoRef={sessaoRef} />}
      </Canvas>

      {estereo && iniciado && <div className={styles.divisoria} aria-hidden />}
      {iniciado && calibrando && <CalibrarPinca sessaoRef={sessaoRef} onFim={() => setCalibrando(false)} />}

      {/* Só aparece em retrato (CSS): o Cardboard precisa do celular deitado. */}
      {iniciado && (
        <div className={styles.gire} role="status">
          <span aria-hidden>📱↻</span>
          <p>Gire o celular para a horizontal</p>
          {!telaCheia && <button onClick={() => void entrarModoImersivo()}>Tela cheia</button>}
        </div>
      )}

      {!iniciado && (
        <div className={styles.inicio}>
          <h1>Holograma Virtual · Cardboard</h1>
          <p>
            Coloque o celular no Cardboard <b>com a câmera traseira livre</b>. Estenda a mão à frente: ✊/🤏 segura,
            girar o pulso gira, abrir a mão em movimento arremessa, 🤏 com as duas mãos redimensiona.
          </p>
          <p className={styles.aviso}>⚠️ Use sentado ou em área livre: o Cardboard tapa a visão ao redor. Faça pausas se sentir enjoo.</p>
          <SeletorCenario valor={cenario.id} onChange={trocarCenario} />
          <SeletorCamera cameras={cameras} cameraId={cameraId} onChange={(id) => trocar(id).catch((e) => setErro(String(e)))} />
          <button onClick={iniciar} disabled={!video}>Entrar no Cardboard</button>
          <p className={styles.privacidade}>🔒 A câmera é processada só no celular; nada é enviado ou salvo.</p>
          {erro && <p className={styles.erro}>Não foi possível iniciar: {erro}</p>}
          <Link href="/">← Início</Link>
        </div>
      )}

      {iniciado && !painel && <button className={styles.engrenagem} onClick={() => setPainel(true)} aria-label="Configurações">⚙</button>}

      {iniciado && painel && (
        <div className={styles.painel}>
          <PainelRastreamento r={r} compacto />
          <SeletorCamera cameras={cameras} cameraId={cameraId} onChange={(id) => trocar(id).catch((e) => setErro(String(e)))} />
          <ControleZoom zoom={zoom} onChange={(v) => aplicarZoom(v).catch((e) => setErro(String(e)))} />
          <SeletorCenario valor={cenario.id} onChange={trocarCenario} />
          <div className={styles.botoes}>
            {!telaCheia && <button onClick={() => void entrarModoImersivo()}>Tela cheia</button>}
            <button onClick={() => setEstereo((v) => !v)}>{estereo ? "Tela única" : "Tela dividida"}</button>
            <button onClick={recentralizar} disabled={!giroscopio} title="a direção para onde você olha vira a frente">
              Recentralizar
            </button>
            
            <button onClick={() => sessaoRef.current.interacao.reiniciar()}>Reiniciar objetos</button>
            <button onClick={() => { setPainel(false); setCalibrando(true); }}>Calibrar pinça</button>
            <button onClick={() => setPainel(false)}>Fechar</button>
          </div>
          {!giroscopio && <p className={styles.nota}>Sem giroscópio neste aparelho: a visão fica fixa.</p>}
          {erro && <p className={styles.erro}>{erro}</p>}
          <Link href="/">← Sair</Link>
        </div>
      )}
    </div>
  );
}
