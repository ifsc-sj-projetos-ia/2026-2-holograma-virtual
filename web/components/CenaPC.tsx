"use client";

import { Canvas } from "@react-three/fiber";
import { useRef, useState } from "react";

import { MAPEAMENTO_PC, type ModoProfundidade } from "@/lib/mapeamento";
import { CENARIOS as CENARIOS_INICIAIS } from "@/lib/catalogo";
import { novaSessao, type SessaoMaos } from "@/lib/sessaoMaos";
import Cenario from "./cena/Cenario";
import Logica from "./cena/Logica";
import MaoVisual from "./cena/MaoVisual";
import Objetos from "./cena/Objetos";
import Piscina from "./cena/Piscina";
import { PainelRastreamento, SeletorCamera } from "./Controles";
import SeletorCenario from "./SeletorCenario";
import { useCamera } from "./useCamera";
import { cenarioDaUrl, useCenario } from "./useCenario";
import { useRastreador } from "./useRastreador";
import styles from "./CenaPC.module.css";


/** Modo PC: webcam frontal, cenário virtual escuro e mãos holográficas. */
export default function CenaPC() {
  const [inicial] = useState(() => cenarioDaUrl());
  const sessaoRef = useRef<SessaoMaos>(novaSessao(MAPEAMENTO_PC, CENARIOS_INICIAIS[inicial]));
  const { cenario, trocar: trocarCenario } = useCenario(sessaoRef, inicial);
  const { video, setVideo, cameras, cameraId, ligar, trocar, ligada } = useCamera(true, "holograma.camera");
  const r = useRastreador(sessaoRef);
  const [erro, setErro] = useState<string | null>(null);
  const [mostrarCamera, setMostrarCamera] = useState(false);
  const [modoZ, setModoZ] = useState<ModoProfundidade>(MAPEAMENTO_PC.profundidade);
  const [painelAberto, setPainelAberto] = useState(true);


  async function iniciar() {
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
        {iniciado && video && r.rastreador && (
          <Logica video={video} rastreador={r.rastreador} sessaoRef={sessaoRef} />
        )}
      </Canvas>

      {!iniciado && (
        <div className={styles.inicio}>
          <h1>Holograma Virtual · modo PC</h1>
          <p>
            Use as mãos na frente da webcam para <b>segurar</b> (✊ ou 🤏), <b>girar</b> (gire o pulso),{" "}
            <b>arremessar</b> (abra a mão em movimento) e <b>redimensionar</b> (🤏 com as duas mãos e afaste).
            ☝️ parado por 2 s reinicia a cena.
          </p>
          <p className={styles.privacidade}>
            🔒 A imagem da câmera é processada só neste computador e nunca é enviada ou salva.
          </p>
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
