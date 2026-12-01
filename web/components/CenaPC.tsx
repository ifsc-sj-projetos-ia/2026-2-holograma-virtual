"use client";

import { Canvas } from "@react-three/fiber";
import Link from "next/link";
import { useRef, useState } from "react";

import { MAPEAMENTO_PC, type ModoProfundidade } from "@/lib/mapeamento";
import { CENARIOS as CENARIOS_INICIAIS } from "@/lib/catalogo";
import { novaSessao, type SessaoMaos } from "@/lib/sessaoMaos";
import Cenario from "./cena/Cenario";
import CartaoInfo from "./cena/CartaoInfo";
import LaserMao from "./cena/LaserMao";
import Logica from "./cena/Logica";
import MaoVisual from "./cena/MaoVisual";
import Objetos from "./cena/Objetos";
import Piscina from "./cena/Piscina";
import { PainelRastreamento, SeletorCamera } from "./Controles";
import SeletorCenario from "./SeletorCenario";
import { useCamera } from "./useCamera";
import { cenarioDaUrl, useCenario } from "./useCenario";
import CalibrarPinca from "./CalibrarPinca";
import { useEmularMaos } from "./useEmularMaos";
import { useRastreador } from "./useRastreador";
import { desbloquearVoz } from "@/lib/voz";
import styles from "./CenaPC.module.css";


/** Modo PC: webcam frontal, cenário virtual escuro e mãos holográficas. */
export default function CenaPC() {
  const [inicial] = useState(() => cenarioDaUrl());
  const sessaoRef = useRef<SessaoMaos>(novaSessao(MAPEAMENTO_PC, CENARIOS_INICIAIS[inicial]));
  const { cenario, trocar: trocarCenario } = useCenario(sessaoRef, inicial);
  const { video, setVideo, cameras, cameraId, ligar, trocar, ligada } = useCamera(true, "holograma.camera");
  const r = useRastreador(sessaoRef);
  useEmularMaos(sessaoRef);
  // Voz: segue o padrão do cenário (ligada nos infantis) até a pessoa escolher.
  const [vozEscolhida, setVoz] = useState<boolean | null>(null);
  const [calibrando, setCalibrando] = useState(false);
  const voz = vozEscolhida ?? cenario.voz;
  const [erro, setErro] = useState<string | null>(null);
  const [mostrarCamera, setMostrarCamera] = useState(false);
  const [modoZ, setModoZ] = useState<ModoProfundidade>(MAPEAMENTO_PC.profundidade);
  const [painelAberto, setPainelAberto] = useState(true);


  async function iniciar() {
    desbloquearVoz(); // no toque, antes de qualquer await
    setErro(null);
    try {
      await Promise.all([r.iniciar(), ligar()]);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  async function trocarCamera(id: string) {
    try {
      await trocar(id);
      sessaoRef.current.ultimoVideo = -1;
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  const iniciado = !!r.rastreador && ligada;

  return (
    <div className={styles.raiz}>
      <video ref={setVideo} className={mostrarCamera ? styles.preview : styles.videoOculto} muted playsInline />

      <Canvas shadows camera={{ position: [0, 0.7, 5.2], fov: 50 }} className={styles.canvas}>
        <Cenario tipo="sala" fundo={cenario.fundo} estrelas={cenario.id === "espaco"} />
        {cenario.id === "piscina" && <Piscina />}
        <Objetos key={cenario.id} objetos={cenario.objetos} sessaoRef={sessaoRef} />
        <MaoVisual indice={0} sessaoRef={sessaoRef} />
        <MaoVisual indice={1} sessaoRef={sessaoRef} />
        <LaserMao indice={0} sessaoRef={sessaoRef} />
        <LaserMao indice={1} sessaoRef={sessaoRef} />
        <CartaoInfo sessaoRef={sessaoRef} voz={voz} />
        {iniciado && video && r.rastreador && (
          <Logica video={video} rastreador={r.rastreador} sessaoRef={sessaoRef} />
        )}
      </Canvas>

      {calibrando && <CalibrarPinca sessaoRef={sessaoRef} onFim={() => setCalibrando(false)} />}

      {!iniciado && (
        <div className={styles.inicio}>
          <Link href="/" className={styles.voltar}>← início</Link>
          <h1>Computador</h1>
          <p>
            Mostre as mãos para a webcam. O laser da mão mira; pinça ou punho segura (até de longe), girar o pulso gira e
            abrir a mão em movimento arremessa. Deixe a mira 1 s num objeto (ou aponte) para ver informações; duas mãos
            afastando abrem peças e mudam o tamanho.
          </p>
          <p className={styles.privacidade}>A imagem da câmera é processada só neste computador e nunca é enviada.</p>
          <SeletorCenario valor={cenario.id} onChange={trocarCenario} />
          <SeletorCamera rotulo="Webcam" cameras={cameras} cameraId={cameraId} onChange={trocarCamera} />
          <button onClick={iniciar} disabled={!video}>Iniciar câmera</button>
          {erro && <p className={styles.erro}>Não foi possível iniciar: {erro}</p>}
        </div>
      )}

      {iniciado && !painelAberto && (
        <button className={styles.abrirPainel} onClick={() => setPainelAberto(true)} aria-label="Abrir painel">⚙</button>
      )}

      {iniciado && painelAberto && (
        <div className={styles.hud}>
          <button className={styles.fecharPainel} onClick={() => setPainelAberto(false)} aria-label="Recolher painel">✕</button>
          <PainelRastreamento r={r} />
          <SeletorCamera rotulo="Webcam" cameras={cameras} cameraId={cameraId} onChange={trocarCamera} />
          {erro && <div className={styles.erro}>{erro}</div>}
          <div className={styles.botoes}>
            <SeletorCenario valor={cenario.id} onChange={trocarCenario} />
            <button onClick={() => sessaoRef.current.interacao.reiniciar()}>Reiniciar cena</button>
            <button onClick={() => setVoz(!voz)}>voz: {voz ? "ligada" : "desligada"}</button>
            <button onClick={() => setCalibrando(true)}>calibrar pinça</button>
            <button onClick={() => setMostrarCamera((v) => !v)}>{mostrarCamera ? "Ocultar" : "Mostrar"} webcam</button>
            <button
              title="espelho: aproximar a mão da câmera traz para perto de você · empurrar: aproximar entra na cena"
              onClick={() => {
                const novo: ModoProfundidade = modoZ === "empurrar" ? "espelho" : "empurrar";
                sessaoRef.current.cfg.profundidade = novo;
                setModoZ(novo);
              }}
            >
              profundidade: {modoZ}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
