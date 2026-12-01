"use client";

import { Canvas, type RootState } from "@react-three/fiber";
import Link from "next/link";
import { useRef, useState } from "react";
import type * as THREE from "three";

import { CENARIOS } from "@/lib/catalogo";
import { MAPEAMENTO_CARDBOARD } from "@/lib/mapeamento";
import { PASSO_ALTURA } from "@/lib/palcoAR";
import { novaSessao, type SessaoMaos } from "@/lib/sessaoMaos";
import Cenario from "../cena/Cenario";
import MaoVisual from "../cena/MaoVisual";
import Objetos from "../cena/Objetos";
import Piscina from "../cena/Piscina";
import { PainelRastreamento } from "../Controles";
import SeletorCenario from "../SeletorCenario";
import { cenarioDaUrl, useCenario } from "../useCenario";
import { useRastreador } from "../useRastreador";
import RenderizadorAR, { type ControleAR } from "./RenderizadorAR";
import styles from "./CenaAR.module.css";

/**
 * Modo AR 6DoF (WebXR + ARCore): os objetos ficam presos a uma mesa virtual no mundo real —
 * dá para caminhar até eles — e a mão 3D cai exatamente sobre a mão real (câmera do ARCore
 * → MediaPipe → mão em metros). Tela dividida para o Cardboard ou tela única.
 */
export default function CenaAR() {
  const [inicial] = useState(() => cenarioDaUrl());
  const sessaoRef = useRef<SessaoMaos>(novaSessao(MAPEAMENTO_CARDBOARD, CENARIOS[inicial]));
  const { cenario, trocar: trocarCenario } = useCenario(sessaoRef, inicial);
  const r = useRastreador(sessaoRef);
  const palcoRef = useRef<THREE.Group>(null);
  const controleRef = useRef<ControleAR>({ estereo: true, ajusteAltura: 0, reposicionar: false, tamanhoMao: 1 });
  const glRef = useRef<RootState["gl"] | null>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const sessaoXR = useRef<XRSession | null>(null);
  const [emSessao, setEmSessao] = useState(false);
  const [estereo, setEstereo] = useState(true);
  const [painel, setPainel] = useState(false);
  const [altura, setAltura] = useState(0);
  const [maoCrianca, setMaoCrianca] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function entrar() {
    setErro(null);
    const xr = navigator.xr;
    if (!xr || !overlay.current || !glRef.current) return setErro("WebXR indisponível: use o Chrome no Android.");
    // requestSession DENTRO do toque, antes de qualquer await (senão o navegador recusa).
    const pedido = xr.requestSession("immersive-ar", {
      requiredFeatures: ["local"],
      optionalFeatures: ["local-floor", "camera-access", "anchors", "dom-overlay"],
      domOverlay: { root: overlay.current },
    });
    const detector = r.rastreador ? Promise.resolve() : r.iniciar("worker");
    Promise.all([pedido, detector])
      .then(async ([sessao]) => {
        const gl = glRef.current!;
        const recursos = (sessao as XRSession & { enabledFeatures?: string[] }).enabledFeatures ?? [];
        if (!recursos.includes("camera-access")) {
          setErro("Este aparelho não liberou a imagem da câmera para o AR: as mãos não serão detectadas.");
        }
        // A mão é desenhada onde foi detectada (sem predição), como no modo direto.
        sessaoRef.current.modo = "principal";
        gl.xr.setReferenceSpaceType(recursos.includes("local-floor") ? "local-floor" : "local");
        await gl.xr.setSession(sessao);
        sessaoXR.current = sessao;
        setEmSessao(true);
        sessao.addEventListener("end", () => {
          sessaoXR.current = null;
          setEmSessao(false);
          setPainel(false);
        });
      })
      .catch((e) => setErro(`Não foi possível entrar no AR: ${e instanceof Error ? e.message : String(e)}`));
  }

  function alternarEstereo() {
    controleRef.current.estereo = !controleRef.current.estereo;
    setEstereo(controleRef.current.estereo);
  }

  function alternarMao() {
    controleRef.current.tamanhoMao = maoCrianca ? 1 : 0.75;
    setMaoCrianca(!maoCrianca);
  }

  function mudarAltura(passos: number) {
    controleRef.current.ajusteAltura += passos * PASSO_ALTURA;
    setAltura(controleRef.current.ajusteAltura);
  }

  return (
    <div className={styles.raiz}>
      <Canvas
        className={styles.canvas}
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [0, 0.6, 4.2], fov: 55, near: 0.01, far: 50 }}
        onCreated={({ gl }) => {
          gl.xr.enabled = true;
          gl.setClearColor(0x000000, 0);
          glRef.current = gl;
        }}
      >
        <group ref={palcoRef}>
          <Cenario tipo="mesa" />
          {cenario.id === "piscina" && <Piscina />}
          <Objetos key={cenario.id} objetos={cenario.objetos} sessaoRef={sessaoRef} />
          <MaoVisual indice={0} sessaoRef={sessaoRef} espessura={0.55} pistasChao={false} />
          <MaoVisual indice={1} sessaoRef={sessaoRef} espessura={0.55} pistasChao={false} />
        </group>
        <RenderizadorAR sessaoRef={sessaoRef} palcoRef={palcoRef} controleRef={controleRef} rastreador={r.rastreador} />
      </Canvas>

      {/* Interface dentro da sessão AR (DOM overlay): fica por cima da câmera. */}
      <div ref={overlay} className={emSessao ? styles.overlay : styles.oculto}>
        {emSessao && !painel && (
          <button className={styles.engrenagem} onClick={() => setPainel(true)} aria-label="Configurações">⚙</button>
        )}
        {emSessao && painel && (
          <div className={styles.painel}>
            <PainelRastreamento r={r} compacto />
            <SeletorCenario valor={cenario.id} onChange={trocarCenario} />
            <div className={styles.linha}>
              <span>Mesa {altura >= 0 ? "+" : ""}{Math.round(altura * 100)} cm</span>
              <button onClick={() => mudarAltura(-1)} aria-label="Baixar a mesa">↓</button>
              <button onClick={() => mudarAltura(1)} aria-label="Subir a mesa">↑</button>
              <button onClick={() => (controleRef.current.reposicionar = true)}>Trazer para a frente</button>
            </div>
            <div className={styles.linha}>
              <button onClick={alternarEstereo}>{estereo ? "Tela única" : "Tela dividida"}</button>
              <button onClick={alternarMao} title="corrige a profundidade para mãos menores">
                Mão: {maoCrianca ? "criança" : "adulto"}
              </button>
              <button onClick={() => sessaoRef.current.interacao.reiniciar()}>Reiniciar objetos</button>
              <button onClick={() => setPainel(false)}>Fechar</button>
              <button onClick={() => void sessaoXR.current?.end()}>Sair do AR</button>
            </div>
          </div>
        )}
      </div>

      {!emSessao && (
        <section className={styles.inicio}>
          <h1>Holograma Virtual · AR</h1>
          <p>
            Os objetos ficam presos a uma <b>mesa virtual no mundo real</b>: dá para caminhar até eles. Use o{" "}
            <b>Chrome</b> no Android com ARCore.
          </p>
          <ol className={styles.passos}>
            <li>Toque em <b>Entrar no AR</b> e aponte o celular para o chão por alguns segundos.</li>
            <li>A mesa aparece à sua frente. Ajuste a altura no ⚙ (Mesa ↑/↓).</li>
            <li>Coloque o celular no Cardboard e use as mãos: ✊/🤏 segura, girar o pulso gira.</li>
          </ol>
          <SeletorCenario valor={cenario.id} onChange={trocarCenario} />
          <label className={styles.opcao}>
            <input type="checkbox" checked={estereo} onChange={alternarEstereo} /> Tela dividida (Cardboard)
          </label>
          <button className={styles.primario} onClick={entrar}>Entrar no AR</button>
          <p className={styles.aviso}>⚠️ Caminhe só em área livre: o Cardboard tapa a visão ao redor.</p>
          <p className={styles.nota}>🔒 A câmera é processada só no celular; nada é enviado ou salvo.</p>
          {erro && <p className={styles.erro}>{erro}</p>}
          <nav className={styles.links}>
            <Link href="/">← Início</Link>
            <Link href="/ar/diagnostico">Diagnóstico do aparelho</Link>
          </nav>
        </section>
      )}
      {emSessao && erro && <p className={styles.erroSessao}>{erro}</p>}
    </div>
  );
}
