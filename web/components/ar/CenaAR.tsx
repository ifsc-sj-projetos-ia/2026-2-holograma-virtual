"use client";

import { Canvas, type RootState } from "@react-three/fiber";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type * as THREE from "three";

import { CENARIOS } from "@/lib/catalogo";
import { MAPEAMENTO_CARDBOARD } from "@/lib/mapeamento";
import { travarHorizontal } from "@/lib/imersivo";
import { PASSO_ALTURA } from "@/lib/palcoAR";
import { novaSessao, type SessaoMaos } from "@/lib/sessaoMaos";
import Cenario from "../cena/Cenario";
import CartaoInfo from "../cena/CartaoInfo";
import LaserMao from "../cena/LaserMao";
import MaoVisual from "../cena/MaoVisual";
import { desbloquearVoz } from "@/lib/voz";
import Objetos from "../cena/Objetos";
import Piscina from "../cena/Piscina";
import { PainelRastreamento } from "../Controles";
import SeletorCenario from "../SeletorCenario";
import { cenarioDaUrl, useCenario } from "../useCenario";
import CalibrarPinca from "../CalibrarPinca";
import { useEmularMaos } from "../useEmularMaos";
import { useRastreador } from "../useRastreador";
import CeuVR from "./CeuVR";
import RenderizadorAR, { type ControleAR } from "./RenderizadorAR";
import styles from "./CenaAR.module.css";

type Suporte = "verificando" | "sim" | "nao";

/** Marca de versão no painel de diagnóstico (confirma que o celular não está com uma versão em cache). */
const VERSAO = "ar-10";

/**
 * Modo Celular (WebXR + ARCore, 6DoF): os objetos ficam presos a uma mesa no mundo real e
 * dá para caminhar até eles. Duas escolhas independentes:
 * - Fundo: câmera (realidade AUMENTADA) ou virtual (realidade VIRTUAL);
 * - Óculos: Cardboard (tela dividida, mãos livres) ou sem óculos (tela única).
 * A mão 3D é projetada pela câmera real (lib/maoMetrica.ts): cai exatamente sobre a mão.
 */
export default function CenaAR() {
  const [inicial] = useState(() => cenarioDaUrl());
  const sessaoRef = useRef<SessaoMaos>(novaSessao(MAPEAMENTO_CARDBOARD, CENARIOS[inicial]));
  const { cenario, trocar: trocarCenario } = useCenario(sessaoRef, inicial);
  const r = useRastreador(sessaoRef);
  useEmularMaos(sessaoRef);
  const palcoRef = useRef<THREE.Group>(null);
  const ceuRef = useRef<THREE.Group>(null);
  const controleRef = useRef<ControleAR>({
    estereo: true, ajusteAltura: 0, reposicionar: false, tamanhoMao: 1, virtual: false, temChao: false,
    status: "procurando", seta: null,
    debug: { quadros: 0, desenhos: 0, leituras: 0, caminho: "—", alvo: "—", mesa: "—", erro: "" },
  });
  const glRef = useRef<RootState["gl"] | null>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const sessaoXR = useRef<XRSession | null>(null);
  const [suporte, setSuporte] = useState<Suporte>(() => (navigator.xr ? "verificando" : "nao"));
  const [emSessao, setEmSessao] = useState(false);
  const [estereo, setEstereo] = useState(true);
  const [virtual, setVirtual] = useState(false);
  const [maoCrianca, setMaoCrianca] = useState(false);
  const [trava, setTrava] = useState<"?" | "ok" | "falhou">("?");
  const [calibrando, setCalibrando] = useState(false);
  const [vozEscolhida, setVoz] = useState<boolean | null>(null);
  const voz = vozEscolhida ?? cenario.voz;
  const [painel, setPainel] = useState(false);
  const [altura, setAltura] = useState(0);
  const [aoVivo, setAoVivo] = useState<{ status: ControleAR["status"]; seta: number | null }>({ status: "procurando", seta: null });
  const [debug, setDebug] = useState("");

  // Erros fora do laço (worker, promessas) também aparecem no painel.
  useEffect(() => {
    const registrar = (msg: string) => (controleRef.current.debug.erro = msg);
    const aoErro = (ev: ErrorEvent) => registrar(ev.message);
    const aoRejeitar = (ev: PromiseRejectionEvent) => registrar(String(ev.reason));
    addEventListener("error", aoErro);
    addEventListener("unhandledrejection", aoRejeitar);
    return () => {
      removeEventListener("error", aoErro);
      removeEventListener("unhandledrejection", aoRejeitar);
    };
  }, []);
  const [erro, setErro] = useState<string | null>(null);

  // O detector de mãos (~17 MB de modelo e runtime) começa a carregar ao abrir a página, num
  // worker: assim já está pronto (ou quase) quando a pessoa entra na sessão.
  const [detector, setDetector] = useState<"carregando" | "pronto" | "falhou">("carregando");
  const iniciarDetector = r.iniciar;
  useEffect(() => {
    iniciarDetector("worker")
      .then(() => {
        sessaoRef.current.modo = "principal"; // mão desenhada onde foi detectada, sem predição
        setDetector("pronto");
      })
      .catch((e) => {
        setDetector("falhou");
        setErro(`O detector de mãos não carregou: ${e instanceof Error ? e.message : String(e)}`);
      });
  }, [iniciarDetector]);

  useEffect(() => {
    navigator.xr?.isSessionSupported("immersive-ar").then((ok) => setSuporte(ok ? "sim" : "nao")).catch(() => setSuporte("nao"));
  }, []);

  // A interface lê o estado do laço do XR algumas vezes por segundo (sem re-renderizar a cada quadro).
  useEffect(() => {
    if (!emSessao) return;
    const id = setInterval(() => {
      const c = controleRef.current;
      setAoVivo((a) => (a.status === c.status && a.seta === c.seta ? a : { status: c.status, seta: c.seta }));
      const d = c.debug;
      setDebug(
        `${VERSAO} · quadros ${d.quadros} · desenhos ${d.desenhos} · leituras ${d.leituras} · tela ${d.caminho} · alvo ${d.alvo}\n` +
          `mesa ${d.mesa} · fundo ${c.virtual ? "virtual" : "câmera"} · detector ${r.rastreador ? r.rastreador.modo + " " + r.rastreador.delegate : "—"}` +
          (d.erro ? `\nERRO: ${d.erro}` : ""),
      );
    }, 150);
    return () => clearInterval(id);
  }, [emSessao, r.rastreador]);

  function entrar() {
    setErro(null);
    const xr = navigator.xr;
    if (!xr || !overlay.current || !glRef.current) return setErro("WebXR indisponível: use o Chrome no Android.");
    // requestSession DENTRO do toque, antes de qualquer await (senão o navegador recusa).
    desbloquearVoz(); // no toque, antes de qualquer await
    const pedido = xr.requestSession("immersive-ar", {
      requiredFeatures: ["local"],
      optionalFeatures: ["local-floor", "camera-access", "anchors", "dom-overlay"],
      domOverlay: { root: overlay.current },
    });
    // A renderização começa JÁ: esperar o detector deixava a sessão só com a câmera do sistema.
    pedido
      .then(async (sessao) => {
        const gl = glRef.current!;
        const recursos = (sessao as XRSession & { enabledFeatures?: string[] }).enabledFeatures ?? [];
        if (!recursos.includes("camera-access")) setErro("O aparelho não liberou a câmera para o AR: as mãos não serão detectadas.");
        controleRef.current.temChao = recursos.includes("local-floor");
        controleRef.current.status = "procurando";
        gl.xr.setReferenceSpaceType(controleRef.current.temChao ? "local-floor" : "local");
        await gl.xr.setSession(sessao);
        // o modo Celular é sempre na horizontal (com ou sem Cardboard)
        void travarHorizontal().then((ok) => setTrava(ok ? "ok" : "falhou"));
        sessaoXR.current = sessao;
        setEmSessao(true);
        sessao.addEventListener("end", () => {
          sessaoXR.current = null;
          setEmSessao(false);
          setPainel(false);
        });
      })
      .catch((e) => setErro(`Não foi possível entrar: ${e instanceof Error ? e.message : String(e)}`));
  }

  function escolherEstereo(v: boolean) {
    controleRef.current.estereo = v;
    setEstereo(v);
  }

  function escolherVirtual(v: boolean) {
    controleRef.current.virtual = v;
    setVirtual(v);
  }

  function alternarMao() {
    controleRef.current.tamanhoMao = maoCrianca ? 1 : 0.75;
    setMaoCrianca(!maoCrianca);
  }

  function mudarAltura(passos: number) {
    controleRef.current.ajusteAltura += passos * PASSO_ALTURA;
    setAltura(controleRef.current.ajusteAltura);
  }

  // Avisos no centro da vista: em tela dividida, um em cada olho.
  const metades = estereo ? [25, 75] : [50];

  return (
    <div className={styles.raiz}>
      <Canvas
        className={styles.canvas}
        gl={{ alpha: true, antialias: true }}
        camera={{ position: [0, 0.6, 4.2], fov: 55, near: 0.01, far: 80 }}
        onCreated={({ gl }) => {
          gl.xr.enabled = true;
          gl.setClearColor(0x000000, 0);
          glRef.current = gl;
        }}
      >
        <CeuVR visivel={virtual} estrelas={cenario.id === "espaco"} ceuRef={ceuRef} />
        <group ref={palcoRef}>
          <Cenario tipo="mesa" />
          {cenario.id === "piscina" && <Piscina />}
          <Objetos key={cenario.id} objetos={cenario.objetos} sessaoRef={sessaoRef} />
          <MaoVisual indice={0} sessaoRef={sessaoRef} espessura={0.8} pistasChao={false} />
          <MaoVisual indice={1} sessaoRef={sessaoRef} espessura={0.8} pistasChao={false} />
          <LaserMao indice={0} sessaoRef={sessaoRef} escala={0.7} />
          <LaserMao indice={1} sessaoRef={sessaoRef} escala={0.7} />
          <CartaoInfo sessaoRef={sessaoRef} voz={voz} escala={0.6} />
        </group>
        <RenderizadorAR sessaoRef={sessaoRef} palcoRef={palcoRef} ceuRef={ceuRef} controleRef={controleRef} rastreador={r.rastreador} />
      </Canvas>

      {/* Interface dentro da sessão (DOM overlay), por cima da imagem. */}
      <div ref={overlay} className={emSessao ? styles.overlay : styles.oculto}>
        {emSessao && (aoVivo.status === "procurando" || detector === "carregando") &&
          metades.map((x) => (
            <p key={x} className={styles.aviso} style={{ left: `${x}%` }}>
              {aoVivo.status === "procurando" ? "procurando o chão · mova o celular devagar" : "carregando o detector de mãos…"}
            </p>
          ))}
        {emSessao && aoVivo.status === "pronto" && aoVivo.seta !== null &&
          metades.map((x) => (
            <span
              key={x}
              className={styles.seta}
              aria-label="os objetos estão nesta direção"
              style={{ left: `${x}%`, transform: transformSeta(aoVivo.seta!) }}
            >
              →
            </span>
          ))}
        {/* Só aparece em retrato (CSS): se o aparelho não deixou travar na horizontal. */}
        {emSessao && (
          <div className={styles.gire} role="status">
            <span aria-hidden>↻</span>
            <p>Gire o celular para a horizontal</p>
            {trava === "falhou" ? (
              <p className={styles.dicaGire}>
                O navegador não deixou travar a tela durante o AR. Ative a <b>rotação automática</b> do Android (no
                painel de atalhos) e deite o celular.
              </p>
            ) : (
              <button onClick={() => void travarHorizontal(overlay.current).then((ok) => setTrava(ok ? "ok" : "falhou"))}>
                Travar na horizontal
              </button>
            )}
          </div>
        )}
        {emSessao && calibrando && <CalibrarPinca sessaoRef={sessaoRef} onFim={() => setCalibrando(false)} />}
        {emSessao && !painel && !calibrando && (
          <button className={styles.engrenagem} onClick={() => setPainel(true)} aria-label="Configurações">
            ···
          </button>
        )}
        {emSessao && painel && (
          <div className={styles.painel}>
            <PainelRastreamento r={r} compacto />
            <pre className={styles.debug}>{debug}</pre>
            <SeletorCenario valor={cenario.id} onChange={trocarCenario} />
            <Escolha rotulo="Fundo" opcoes={[["Câmera · AR", false], ["Virtual · VR", true]]} valor={virtual} onChange={escolherVirtual} />
            <Escolha rotulo="Óculos" opcoes={[["Cardboard", true], ["Sem óculos", false]]} valor={estereo} onChange={escolherEstereo} />
            <div className={styles.linha}>
              <span className={styles.rotulo}>Mesa</span>
              <button onClick={() => mudarAltura(-1)} aria-label="Baixar a mesa">−</button>
              <span className={styles.valor}>{altura >= 0 ? "+" : ""}{Math.round(altura * 100)} cm</span>
              <button onClick={() => mudarAltura(1)} aria-label="Subir a mesa">+</button>
              <button onClick={() => (controleRef.current.reposicionar = true)}>Trazer para a frente</button>
            </div>
            <div className={styles.linha}>
              <button onClick={alternarMao} title="corrige a profundidade para mãos menores">
                Mão de {maoCrianca ? "criança" : "adulto"}
              </button>
              <button onClick={() => sessaoRef.current.interacao.reiniciar()}>Reiniciar objetos</button>
              <button onClick={() => setVoz(!voz)}>Voz {voz ? "ligada" : "desligada"}</button>
              <button onClick={() => { setPainel(false); setCalibrando(true); }}>Calibrar pinça</button>
            </div>
            <div className={styles.linha}>
              <button className={styles.primario} onClick={() => setPainel(false)}>Voltar</button>
              <button onClick={() => void sessaoXR.current?.end()}>Sair</button>
            </div>
          </div>
        )}
      </div>

      {!emSessao && (
        <main className={styles.inicio}>
          <Link href="/" className={styles.voltar}>← início</Link>
          <header>
            <h1>Celular</h1>
            <p>Segure objetos 3D com as mãos. Eles ficam presos no lugar: caminhe até eles.</p>
          </header>

          {suporte === "nao" ? (
            <div className={styles.semSuporte}>
              <p>Este navegador não oferece realidade aumentada (precisa de Android, Chrome e ARCore).</p>
              <Link href={`/cardboard?cenario=${cenario.id}`} className={styles.botao}>Usar o modo simples (só giroscópio) →</Link>
            </div>
          ) : (
            <>
              <div className={styles.opcoes}>
                <SeletorCenario valor={cenario.id} onChange={trocarCenario} />
                <Escolha rotulo="Fundo" opcoes={[["Câmera · AR", false], ["Virtual · VR", true]]} valor={virtual} onChange={escolherVirtual} />
                <Escolha rotulo="Óculos" opcoes={[["Cardboard", true], ["Sem óculos", false]]} valor={estereo} onChange={escolherEstereo} />
              </div>
              <button className={styles.entrar} onClick={entrar} disabled={suporte !== "sim"}>
                {suporte === "verificando" ? "verificando o aparelho…" : "Entrar →"}
              </button>
              <ul className={styles.notas}>
                <li><b>AR</b> mostra a sala pela câmera; <b>VR</b> troca a sala por um ambiente virtual.</li>
                <li><b>Cardboard</b> divide a tela em dois olhos e deixa as mãos livres.</li>
                <li>Caminhe só em área livre. A câmera é processada no aparelho; nada é enviado.</li>
              </ul>
            </>
          )}
          {erro && <p className={styles.erro}>{erro}</p>}
          <nav className={styles.rodape}>
            <Link href="/ar/diagnostico">diagnóstico</Link>
            <Link href={`/cardboard?cenario=${cenario.id}`}>modo simples</Link>
          </nav>
        </main>
      )}
      {emSessao && erro && <p className={styles.erroSessao}>{erro}</p>}
    </div>
  );
}

/** Seta afastada do centro da vista na direção dos objetos (ângulo de tela: 0 = direita, π/2 = cima). */
function transformSeta(angulo: number): string {
  const raio = Math.min(innerWidth * 0.18, innerHeight * 0.3);
  const dx = Math.cos(angulo) * raio;
  const dy = -Math.sin(angulo) * raio;
  return `translate(-50%, -50%) translate(${dx}px, ${dy}px) rotate(${-angulo}rad)`;
}

/** Controle segmentado (duas opções lado a lado). */
function Escolha<T>({ rotulo, opcoes, valor, onChange }: {
  rotulo: string;
  opcoes: [string, T][];
  valor: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className={styles.escolha} role="radiogroup" aria-label={rotulo}>
      <span className={styles.rotulo}>{rotulo}</span>
      <div className={styles.segmentos}>
        {opcoes.map(([nome, v]) => (
          <button key={nome} role="radio" aria-checked={v === valor} data-ativo={v === valor} onClick={() => onChange(v)}>
            {nome}
          </button>
        ))}
      </div>
    </div>
  );
}
