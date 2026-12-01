"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import {
  contarPorGesto, desfazerUltima, nomeArquivo, paraCsv, pessoaIdValido, type AmostraColeta, type Dominio,
} from "@/lib/coleta";
import { RastreadorAssincrono, type ResultadoDeteccao } from "@/lib/rastreadorAssincrono";
import { GESTOS, type Gesto } from "@/lib/tipos";
import { CORES_GESTO, LIGACOES, NOMES_GESTO } from "./cena/constantes";
import { manterTelaLigada } from "@/lib/imersivo";
import { SeletorCamera } from "./Controles";
import { useCamera } from "./useCamera";
import styles from "./Coleta.module.css";

const SEGUNDOS_CONTAGEM = 3;
const SEGUNDOS_GRAVACAO = 10;
const META_POR_GESTO = 150; // amostras (~10 s a 15 detecções/s)

const INSTRUCOES: Record<Gesto, string> = {
  ABERTA: "mão aberta, dedos esticados",
  PUNHO: "mão fechada",
  PINCA: "ponta do polegar encostando na do indicador",
  APONTAR: "só o indicador esticado",
  OUTRO: "qualquer outra posição (joinha, paz, mão relaxada…)",
};

type Fase = { tipo: "parado" } | { tipo: "contagem"; gesto: Gesto; restante: number } | { tipo: "gravando"; gesto: Gesto; restante: number };

function desenhar(canvas: HTMLCanvasElement, r: ResultadoDeteccao, cor: string) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (canvas.width !== r.largura) canvas.width = r.largura;
  if (canvas.height !== r.altura) canvas.height = r.altura;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineWidth = 4;
  ctx.strokeStyle = cor;
  ctx.fillStyle = "#ffffff";
  for (const { pontos } of r.maos) {
    for (const [a, b] of LIGACOES) {
      ctx.beginPath();
      ctx.moveTo(pontos[a].x * canvas.width, pontos[a].y * canvas.height);
      ctx.lineTo(pontos[b].x * canvas.width, pontos[b].y * canvas.height);
      ctx.stroke();
    }
    for (const p of pontos) {
      ctx.beginPath();
      ctx.arc(p.x * canvas.width, p.y * canvas.height, 4, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
}

/**
 * Coleta própria de gestos (experimentos E2–E4).
 * Grava só os pontos da mão, no navegador; o CSV é baixado pelo próprio usuário.
 */
export default function Coleta() {
  const [pessoaId, setPessoaId] = useState("");
  const [dominio, setDominio] = useState<Dominio>("pc");
  const [consentimento, setConsentimento] = useState(false);
  const [amostras, setAmostras] = useState<AmostraColeta[]>([]);
  const [fase, setFase] = useState<Fase>({ tipo: "parado" });
  const [erro, setErro] = useState<string | null>(null);
  const [maosVisiveis, setMaosVisiveis] = useState(0);
  const [rastreador, setRastreador] = useState<RastreadorAssincrono | null>(null);
  const { video, setVideo, cameras, cameraId, ligar, trocar, ligada } = useCamera(
    dominio === "pc",
    `holograma.coleta.${dominio}`,
    dominio === "pc" ? "holograma.camera" : "holograma.cardboard.camera",
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Valores lidos pelo callback da detecção (fora do ciclo do React).
  const gravandoRef = useRef<{ gesto: Gesto; gravacao: number; inicio: number } | null>(null);
  const gravacaoRef = useRef(0);
  const dadosRef = useRef({ pessoaId, dominio });
  const liberarTela = useRef<(() => void) | null>(null);
  useEffect(() => () => liberarTela.current?.(), []);

  useEffect(() => {
    dadosRef.current = { pessoaId, dominio };
  }, [pessoaId, dominio]);

  useEffect(() => () => rastreador?.encerrar(), [rastreador]);

  // Envia cada quadro novo da câmera ao detector.
  useEffect(() => {
    if (!rastreador || !video || !ligada) return;
    let quadro = 0;
    let ultimo = -1;
    const loop = () => {
      if (video.currentTime !== ultimo && rastreador.enviar(video)) ultimo = video.currentTime;
      quadro = requestAnimationFrame(loop);
    };
    quadro = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(quadro);
  }, [rastreador, video, ligada]);

  function aoDetectar(r: ResultadoDeteccao) {
    const g = gravandoRef.current;
    if (canvasRef.current) desenhar(canvasRef.current, r, g ? CORES_GESTO[g.gesto] : "#7dd3fc");
    setMaosVisiveis(r.maos.length);
    if (!g || r.maos.length === 0) return;
    const { pessoaId: id, dominio: dom } = dadosRef.current;
    const novas = r.maos.map((m) => ({
      pessoaId: id, dominio: dom, gravacao: g.gravacao, gesto: g.gesto, mao: m.lado,
      largura: r.largura, altura: r.altura, tMs: r.t - g.inicio, pontos: m.pontos,
    }));
    setAmostras((a) => [...a, ...novas]);
  }

  async function abrir() {
    setErro(null);
    try {
      const r = new RastreadorAssincrono(aoDetectar);
      await Promise.all([r.iniciar("GPU", 1, "principal"), ligar()]);
      setRastreador(r);
      liberarTela.current = await manterTelaLigada(); // a tela não apaga no meio da gravação
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  function gravar(gesto: Gesto) {
    if (fase.tipo !== "parado") return;
    let restante = SEGUNDOS_CONTAGEM;
    setFase({ tipo: "contagem", gesto, restante });
    const contagem = setInterval(() => {
      restante -= 1;
      if (restante > 0) {
        setFase({ tipo: "contagem", gesto, restante });
        return;
      }
      clearInterval(contagem);
      gravacaoRef.current += 1;
      gravandoRef.current = { gesto, gravacao: gravacaoRef.current, inicio: performance.now() };
      let resta = SEGUNDOS_GRAVACAO;
      setFase({ tipo: "gravando", gesto, restante: resta });
      const gravando = setInterval(() => {
        resta -= 1;
        if (resta > 0) {
          setFase({ tipo: "gravando", gesto, restante: resta });
          return;
        }
        clearInterval(gravando);
        gravandoRef.current = null;
        setFase({ tipo: "parado" });
      }, 1000);
    }, 1000);
  }

  function baixar() {
    const blob = new Blob([paraCsv(amostras)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeArquivo(pessoaId, dominio);
    a.click();
    URL.revokeObjectURL(url);
  }

  const contagem = contarPorGesto(amostras);
  const podeAbrir = pessoaIdValido(pessoaId) && consentimento && !!video;
  const pronto = ligada && !!rastreador;
  const espelhar = dominio === "pc";

  return (
    <main className={styles.raiz}>
      <header className={styles.topo}>
        <Link href="/">← Início</Link>
        <h1>Coleta de gestos</h1>
      </header>

      {!pronto && (
        <section className={styles.cartao}>
          <h2>1. Participante</h2>
          <label className={styles.campo}>
            ID anônimo (nunca o nome)
            <input value={pessoaId} onChange={(e) => setPessoaId(e.target.value.toLowerCase().trim())} placeholder="ex.: p01" />
          </label>
          {pessoaId && !pessoaIdValido(pessoaId) && <p className={styles.erro}>Use de 2 a 12 letras minúsculas ou números.</p>}
          <fieldset className={styles.campo}>
            <legend>Onde a câmera está</legend>
            <label><input type="radio" checked={dominio === "pc"} onChange={() => setDominio("pc")} /> Computador (webcam de frente)</label>
            <label><input type="radio" checked={dominio === "cardboard"} onChange={() => setDominio("cardboard")} /> Celular (câmera traseira, como no modo Celular)</label>
          </fieldset>
          {dominio === "cardboard" && (
            <p className={styles.dicaCelular}>
              <b>Como segurar:</b> celular na altura dos olhos com uma mão, câmera traseira para a frente. Faça os gestos com
              a <b>outra mão</b>, à frente do celular, como se fosse pegar um objeto — a câmera vê as costas da mão, igual
              ao uso real. Depois troque de mão e grave de novo.
            </p>
          )}
          <SeletorCamera cameras={cameras} cameraId={cameraId} onChange={(id) => trocar(id)} />
          <label className={styles.consentimento}>
            <input type="checkbox" checked={consentimento} onChange={(e) => setConsentimento(e.target.checked)} />
            <span>
              Concordo em gravar <b>apenas as coordenadas da minha mão</b> (nenhuma imagem é salva ou enviada), identificadas
              só pelo ID anônimo, para o projeto da disciplina ICD. Posso pedir a exclusão a qualquer momento.
            </span>
          </label>
          <button className={styles.primario} disabled={!podeAbrir} onClick={abrir}>Abrir câmera</button>
          {erro && <p className={styles.erro}>Não foi possível abrir a câmera: {erro}</p>}
        </section>
      )}

      <section className={pronto ? styles.palco : styles.oculto}>
        <div className={styles.video} style={{ transform: espelhar ? "scaleX(-1)" : undefined }}>
          <video ref={setVideo} muted playsInline />
          <canvas ref={canvasRef} />
        </div>
        <div className={styles.status} aria-live="polite">
          {fase.tipo === "contagem" && <>Prepare: <b>{NOMES_GESTO[fase.gesto]}</b> em {fase.restante}…</>}
          {fase.tipo === "gravando" && (
            <>🔴 Gravando <b style={{ color: CORES_GESTO[fase.gesto] }}>{NOMES_GESTO[fase.gesto]}</b> — {fase.restante} s.
              {dominio === "cardboard"
                ? "Mexa a mão devagar à frente do celular: perto e longe, para os lados, girando o pulso."
                : "Mexa a mão devagar: perto e longe, vista de cima e de frente, girando o pulso."}</>
          )}
          {fase.tipo === "parado" && (maosVisiveis ? "Mão detectada ✔. Escolha um gesto para gravar." : "Mostre uma mão para a câmera.")}
        </div>
      </section>

      {pronto && (
        <section className={styles.cartao}>
          <h2>2. Grave cada gesto (participante {pessoaId}, {dominio === "pc" ? "computador" : "celular"})</h2>
          <SeletorCamera cameras={cameras} cameraId={cameraId} onChange={(id) => trocar(id).catch((e) => setErro(String(e)))} />
          <div className={styles.gestos}>
            {GESTOS.map((g) => (
              <button
                key={g}
                className={styles.gesto}
                style={{ borderColor: CORES_GESTO[g] }}
                disabled={fase.tipo !== "parado"}
                onClick={() => gravar(g)}
                title={INSTRUCOES[g]}
              >
                <span className={styles.nomeGesto}>{NOMES_GESTO[g]}</span>
                <span className={styles.dica}>{INSTRUCOES[g]}</span>
                <progress max={META_POR_GESTO} value={Math.min(contagem[g], META_POR_GESTO)} />
                <span>{contagem[g]} amostras</span>
              </button>
            ))}
          </div>
          <div className={styles.acoes}>
            <button disabled={!amostras.length || fase.tipo !== "parado"} onClick={() => setAmostras(desfazerUltima)}>
              Desfazer última gravação
            </button>
            <button className={styles.primario} disabled={!amostras.length} onClick={baixar}>
              Baixar CSV ({amostras.length} amostras)
            </button>
          </div>
          <p className={styles.nota}>
            Envie o CSV baixado para quem treina o modelo. No repositório: coloque-o em <code>data/landmarks/</code> e rode{" "}
            <code>python -m holograma.treino --incluir-propria</code> (treina e atualiza o app) e{" "}
            <code>python -m holograma.experimentos</code> (mede o ganho).
          </p>
        </section>
      )}
    </main>
  );
}
