import type { Classificador } from "./classificador";
import { FiltroGesto } from "./estabilidade";
import { LIMITES_PADRAO } from "./fisica";
import { Interacao, PRIMITIVOS, type DefinicaoObjeto, type MaoEntrada } from "./interacao";
import {
  anguloMao, centroPegada, centroPinca, giroMao, pontoParaMundo, profundidade, sinalProfundidade, type ConfigMapeamento,
} from "./mapeamento";
import type { ModoRastreamento, ResultadoDeteccao } from "./rastreadorAssincrono";
import { SuavizadorV3 } from "./suavizacao";
import type { Gesto, PontoMao, V3 } from "./tipos";

/** Uma mão pronta para desenhar, já no espaço do mundo 3D. */
export interface MaoVisivel {
  id: string;
  pontos: V3[];
  pega: V3;            // ponto de pegada no mundo (palma ou pinça)
  gesto: Gesto;
  confianca: number;
  segurando: string | null;
  alvo: string | null; // objeto livre ao alcance (é destacado na cena)
  // leitura anterior da mesma mão, para a predição do modo fluido
  t: number;
  tAnterior: number | null;
  pontosAnteriores: V3[] | null;
  pegaAnterior: V3 | null;
}

/**
 * Estado mutável de uma sessão de interação (PC ou Cardboard).
 * Fica num ref do React e só é alterado em callbacks e no useFrame.
 */
export interface SessaoMaos {
  interacao: Interacao;
  maos: MaoVisivel[];
  filtros: Map<string, FiltroGesto>;
  suavizadores: Map<string, SuavizadorV3>;
  cfg: ConfigMapeamento;
  /** "principal" = direto (padrão, preferido no teste de uso); "worker" = fluido com predição. */
  modo: ModoRastreamento;
  /** Suavização One Euro (desligada por padrão: somava atraso no teste de uso). */
  suavizar: boolean;
  /**
   * Câmera → mundo. Identidade no PC (câmera fixa). No Cardboard aplica a rotação da
   * cabeça (giroscópio), para a mão acompanhar o olhar e os objetos ficarem fixos no mundo.
   */
  paraMundo: (v: V3) => V3;
  /** Posição exibida do ponto de pegada de cada mão (calculada por MaoVisual). */
  pegaExibida: Map<string, V3>;
  ultimoVideo: number;
  quadros: number[];
}

const PONTAS_DEDOS = [4, 8, 12, 16, 20];

export function novaSessao(cfg: ConfigMapeamento, objetos: DefinicaoObjeto[] = PRIMITIVOS): SessaoMaos {
  return {
    interacao: new Interacao(LIMITES_PADRAO, objetos),
    maos: [],
    filtros: new Map(),
    suavizadores: new Map(),
    cfg: { ...cfg },
    modo: "principal",
    suavizar: false,
    paraMundo: (v) => v,
    pegaExibida: new Map(),
    ultimoVideo: -1,
    quadros: [],
  };
}

/**
 * Processa uma detecção: classifica os gestos, converte as mãos para o mundo 3D
 * e atualiza a interação (segurar, girar, arremessar, escalar).
 */
export function processarDeteccao(s: SessaoMaos, r: ResultadoDeteccao, classificador: Classificador): void {
  const t = r.t / 1000;
  const cfg = s.cfg;
  const { largura, altura } = r;
  const aspecto = largura / altura;
  const usados = new Set<string>();
  const entradas: MaoEntrada[] = [];
  const visiveis: MaoVisivel[] = [];

  r.maos.forEach(({ lado, pontos: pts }, i) => {
    let id = lado;
    if (usados.has(id)) id = `${id}${i}`;
    usados.add(id);

    const bruto = classificador.classificar(pts, largura, altura);
    // Direto: 3 de 5 leituras. Fluido (detecção mais espaçada): 2 de 3.
    const filtro = s.filtros.get(id) ?? (s.modo === "principal" ? new FiltroGesto(5, 3) : new FiltroGesto(3, 2));
    s.filtros.set(id, filtro);
    const gesto = filtro.atualizar(bruto.gesto);

    // Opcional: suaviza o centro da palma e desloca a mão inteira junto.
    const z = profundidade(pts, aspecto, cfg);
    const centroBruto = pontoParaMundo(centroPegada(pts), z, cfg);
    let desloc: V3 = [0, 0, 0];
    if (s.suavizar) {
      const suav = s.suavizadores.get(id) ?? new SuavizadorV3();
      s.suavizadores.set(id, suav);
      const centro = suav.filtrar(centroBruto, t);
      desloc = [centro[0] - centroBruto[0], centro[1] - centroBruto[1], centro[2] - centroBruto[2]];
    }
    const mundo = (p: PontoMao, dz = 0): V3 => {
      const w = pontoParaMundo(p, z + dz, cfg);
      return s.paraMundo([w[0] + desloc[0], w[1] + desloc[1], w[2] + desloc[2]]);
    };

    const pega = mundo(gesto === "PINCA" ? centroPinca(pts) : centroPegada(pts));
    const dzPonto = (p: PontoMao) => -sinalProfundidade(cfg) * (p.z ?? 0) * 3;
    entradas.push({
      id, gesto, pos: pega,
      angulo: anguloMao(pts, aspecto, cfg.espelhar),
      giro: giroMao(pts, aspecto, cfg.espelhar),
      // pontas dos dedos + centro da palma: os pontos que empurram objetos
      contatos: [...PONTAS_DEDOS.map((k) => mundo(pts[k], dzPonto(pts[k]))), mundo(centroPegada(pts))],
    });
    const anterior = s.maos.find((m) => m.id === id);
    visiveis.push({
      id,
      gesto,
      confianca: bruto.confianca,
      segurando: null,
      alvo: null,
      pega,
      t: r.t,
      tAnterior: anterior?.t ?? null,
      pontosAnteriores: anterior?.pontos ?? null,
      pegaAnterior: anterior?.pega ?? null,
      // o z relativo de cada ponto (dedos à frente ou atrás do pulso) segue o sentido da profundidade
      pontos: pts.map((p) => mundo(p, -sinalProfundidade(cfg) * (p.z ?? 0) * 3)),
    });
  });
  for (const id of [...s.filtros.keys()]) if (!usados.has(id)) s.filtros.delete(id);
  for (const id of [...s.suavizadores.keys()]) if (!usados.has(id)) s.suavizadores.delete(id);

  s.interacao.atualizar(t, 0, entradas, false);
  for (const m of visiveis) {
    m.segurando = s.interacao.segurando(m.id);
    m.alvo = m.segurando ? null : s.interacao.alvoAlcancavel(m.pega)?.id ?? null;
  }
  s.maos = visiveis;
}

/** FPS de renderização a partir dos instantes dos últimos quadros. */
export function fpsRecente(quadros: number[]): number {
  return quadros.length > 1 ? (1000 * (quadros.length - 1)) / (quadros[quadros.length - 1] - quadros[0]) : 0;
}
