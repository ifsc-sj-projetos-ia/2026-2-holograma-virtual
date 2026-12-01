"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

import { calibrarPinca, LIMIARES_PADRAO, salvarLimiares, type LimiaresPinca, type ResultadoCalibragem } from "@/lib/pinca";
import type { SessaoMaos } from "@/lib/sessaoMaos";
import styles from "./CalibrarPinca.module.css";

type Etapa = "aberta" | "pinca" | "resultado";

const CONTAGEM = 3; // s antes de gravar
const GRAVACAO = 2.5; // s gravando cada pose

const INSTRUCAO: Record<Exclude<Etapa, "resultado">, { titulo: string; texto: string }> = {
  aberta: { titulo: "1 · Mão aberta", texto: "Mostre a mão aberta para a câmera, com o polegar bem afastado do indicador." },
  pinca: { titulo: "2 · Pinça", texto: "Agora encoste a ponta do polegar na ponta do indicador e segure." },
};

/**
 * Calibragem pessoal da pinça (lib/pinca.ts): grava a razão polegar–indicador com a mão
 * aberta e com a pinça, calcula os limiares da pessoa e deixa testar antes de salvar.
 * Fica salva neste aparelho.
 */
export default function CalibrarPinca({ sessaoRef, onFim }: { sessaoRef: RefObject<SessaoMaos>; onFim: () => void }) {
  const [etapa, setEtapa] = useState<Etapa>("aberta");
  const [fase, setFase] = useState<"contagem" | "gravando">("contagem");
  const [restante, setRestante] = useState(CONTAGEM);
  const [semMao, setSemMao] = useState(false);
  const [resultado, setResultado] = useState<ResultadoCalibragem | null>(null);
  const [aoVivo, setAoVivo] = useState({ forca: 0, fechada: false });
  const leituras = useRef<{ aberta: number[]; pinca: number[] }>({ aberta: [], pinca: [] });
  // Limiares de antes (para "Cancelar"/"Refazer" voltarem a eles), guardados ao abrir.
  const anteriores = useRef<LimiaresPinca>(LIMIARES_PADRAO);
  useEffect(() => {
    anteriores.current = sessaoRef.current.limiaresPinca;
  }, [sessaoRef]);

  // Contagem e gravação de cada pose (lê a razão da mão visível 20 vezes por segundo).
  useEffect(() => {
    if (etapa === "resultado") return;
    let t = 0;
    const id = setInterval(() => {
      t += 0.05;
      const mao = sessaoRef.current.maos[0];
      setSemMao(!mao);
      if (fase === "contagem") {
        setRestante(Math.max(0, Math.ceil(CONTAGEM - t)));
        if (t >= CONTAGEM) {
          setFase("gravando");
        }
        return;
      }
      if (mao && Number.isFinite(mao.razaoPinca)) leituras.current[etapa].push(mao.razaoPinca);
      setRestante(Math.max(0, GRAVACAO - t));
      if (t >= GRAVACAO) {
        if (etapa === "aberta") {
          setEtapa("pinca");
          setFase("contagem");
        } else {
          const r = calibrarPinca(leituras.current.aberta, leituras.current.pinca);
          if (r.ok) sessaoRef.current.limiaresPinca = r.limiares; // já vale para testar
          setResultado(r);
          setEtapa("resultado");
        }
      }
    }, 50);
    return () => clearInterval(id);
  }, [etapa, fase, sessaoRef]);

  // No resultado: indicador ao vivo para a pessoa testar a pinça antes de salvar.
  useEffect(() => {
    if (etapa !== "resultado") return;
    const id = setInterval(() => {
      const mao = sessaoRef.current.maos[0];
      setAoVivo({ forca: mao?.forcaPinca ?? 0, fechada: mao?.gesto === "PINCA" });
    }, 80);
    return () => clearInterval(id);
  }, [etapa, sessaoRef]);

  function refazer() {
    leituras.current = { aberta: [], pinca: [] };
    sessaoRef.current.limiaresPinca = anteriores.current;
    setResultado(null);
    setEtapa("aberta");
    setFase("contagem");
    setRestante(CONTAGEM);
  }

  function salvar() {
    if (resultado?.ok) salvarLimiares(resultado.limiares);
    onFim();
  }

  function cancelar() {
    sessaoRef.current.limiaresPinca = anteriores.current;
    onFim();
  }

  function usarPadrao() {
    salvarLimiares(null);
    sessaoRef.current.limiaresPinca = LIMIARES_PADRAO;
    onFim();
  }

  return (
    <div className={styles.raiz} role="dialog" aria-label="Calibrar a pinça">
      <p className={styles.rotulo}>calibrar a pinça</p>
      {etapa !== "resultado" ? (
        <>
          <h2>{INSTRUCAO[etapa].titulo}</h2>
          <p className={styles.texto}>{INSTRUCAO[etapa].texto}</p>
          <div className={styles.estado}>
            {fase === "contagem" ? (
              <span className={styles.numero}>{restante}</span>
            ) : (
              <div className={styles.barra}>
                <span style={{ width: `${(1 - restante / GRAVACAO) * 100}%` }} />
              </div>
            )}
            <span className={styles.suave}>{fase === "contagem" ? "prepare-se" : "gravando…"}</span>
          </div>
          {semMao && <p className={styles.aviso}>Não estou vendo a mão: deixe-a toda dentro da câmera.</p>}
          <div className={styles.botoes}>
            <button onClick={cancelar}>Cancelar</button>
          </div>
        </>
      ) : resultado?.ok ? (
        <>
          <h2>Pronto</h2>
          <p className={styles.texto}>
            Sua pinça fecha abaixo de <b>{resultado.limiares.fechar.toFixed(2)}</b> e abre acima de{" "}
            <b>{resultado.limiares.abrir.toFixed(2)}</b> (mão aberta ≈ {resultado.aberta.toFixed(2)}, pinça ≈{" "}
            {resultado.fechada.toFixed(2)}). Teste agora:
          </p>
          <div className={styles.teste} data-fechada={aoVivo.fechada}>
            <div className={styles.barra}>
              <span style={{ width: `${aoVivo.forca * 100}%` }} />
            </div>
            <span>{aoVivo.fechada ? "pinça fechada" : "pinça aberta"}</span>
          </div>
          <div className={styles.botoes}>
            <button className={styles.primario} onClick={salvar}>Salvar</button>
            <button onClick={refazer}>Refazer</button>
            <button onClick={usarPadrao}>Usar o padrão</button>
          </div>
        </>
      ) : (
        <>
          <h2>Não deu certo</h2>
          <p className={styles.texto}>{resultado?.motivo}</p>
          <div className={styles.botoes}>
            <button className={styles.primario} onClick={refazer}>Tentar de novo</button>
            <button onClick={cancelar}>Cancelar</button>
          </div>
        </>
      )}
    </div>
  );
}
