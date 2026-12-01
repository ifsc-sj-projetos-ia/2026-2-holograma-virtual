import { raioDaMao, raioDoOmbro, suavizarRaio, type Raio } from "./apontar";
import type { Classificador } from "./classificador";
import { DetectorPinca, lerLimiares, razaoPinca, type LimiaresPinca } from "./pinca";
import { FiltroGesto } from "./estabilidade";
import { LIMITES_PADRAO, type Limites } from "./fisica";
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
  /** Força da pinça geométrica (0 = dedos afastados, 1 = pinça fechada). */
  forcaPinca: number;
  /** Razão polegar–indicador / tamanho da mão (usada na calibragem). */
  razaoPinca: number;
  segurando: string | null;
  alvo: string | null; // objeto livre ao alcance (é destacado na cena)
  /** Raio do olho pela ponta do indicador (o laser de apontar). */
  raio: Raio;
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
  /** Pinça geométrica de cada mão (com histerese) e os limiares (padrão ou calibrados). */
  pincas: Map<string, DetectorPinca>;
  limiaresPinca: LimiaresPinca;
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
  /** Posição do olho (a câmera da cena), em unidades da cena: origem do raio de apontar. */
  olho: V3;
  /**
   * Modo AR: direção do olhar (unidades da cena) e escala (m por unidade). Com isso o laser
   * sai de um ombro estimado a partir da cabeça real, como no Quest. Sem isso (PC), o ombro
   * é estimado a partir da mão.
   */
  cabeca?: { frente: V3; metrosPorUnidade: number };
  /** Laser suavizado de cada mão (tira o tremor da detecção). */
  raios: Map<string, Raio>;
  /**
   * Modo AR: converte a mão detectada (pixels + forma real em metros) direto em pontos da
   * cena, pela câmera real do quadro `t`. Quando devolve pontos, substitui o "palco" fixo do
   * mapeamento — a mão 3D fica exatamente sobre a mão real. `null`: usa o mapeamento.
   */
  projetor?: (pontos: PontoMao[], mundo: PontoMao[] | undefined, t: number) => V3[] | null;
  ultimoVideo: number;
  quadros: number[];
}

/** Pontas (4, 8, 12, 16, 20), falanges do meio (6, 10, 14, 18) e nós dos dedos (5, 9, 13, 17). */
const PONTOS_CONTATO = [4, 8, 12, 16, 20, 6, 10, 14, 18, 5, 9, 13, 17];

/** Objetos, limites e gravidade iniciais (um cenário de lib/catalogo.ts serve). */
export interface CenaInicial {
  objetos: DefinicaoObjeto[];
  limites?: Limites;
  gravidade?: number;
}

/** Olho padrão: a câmera do modo PC. */
export const OLHO_PC: V3 = [0, 0.7, 5.2];

export function novaSessao(cfg: ConfigMapeamento, cena: CenaInicial = { objetos: PRIMITIVOS }, olho: V3 = OLHO_PC): SessaoMaos {
  return {
    interacao: new Interacao(cena.limites ?? LIMITES_PADRAO, cena.objetos, cena.gravidade ?? 1),
    maos: [],
    filtros: new Map(),
    pincas: new Map(),
    limiaresPinca: lerLimiares(), // calibragem salva neste aparelho (ou o padrão)
    suavizadores: new Map(),
    cfg: { ...cfg },
    modo: "principal",
    suavizar: false,
    paraMundo: (v) => v,
    pegaExibida: new Map(),
    olho: [...olho] as V3,
    raios: new Map(),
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

  r.maos.forEach(({ lado, pontos: pts, mundo: forma }, i) => {
    let id = lado;
    if (usados.has(id)) id = `${id}${i}`;
    usados.add(id);

    const bruto = classificador.classificar(pts, largura, altura);
    // Direto: 3 de 5 leituras. Fluido (detecção mais espaçada): 2 de 3.
    const filtro = s.filtros.get(id) ?? (s.modo === "principal" ? new FiltroGesto(5, 3) : new FiltroGesto(3, 2));
    s.filtros.set(id, filtro);
    const classificado = filtro.atualizar(bruto.gesto);

    // Pinça GEOMÉTRICA (lib/pinca.ts): imediata e independente do modelo. Ela decide a
    // pinça; o modelo continua decidindo punho, mão aberta e apontar.
    const detector = s.pincas.get(id) ?? new DetectorPinca();
    detector.limiares = s.limiaresPinca;
    s.pincas.set(id, detector);
    const pincando = detector.atualizar(razaoPinca(pts, forma, aspecto));
    const gesto: Gesto = classificado === "PUNHO" ? "PUNHO" : pincando ? "PINCA" : classificado === "PINCA" ? "OUTRO" : classificado;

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

    // Segurando, o ponto de pegada é a pinça: meio das pontas do polegar e do indicador, onde
    // o objeto deve ficar. Vale também quando a mão JÁ segura algo e o gesto lido no quadro é
    // incerto (OUTRO/APONTAR): senão o objeto pularia para trás da mão. Mão livre e aberta:
    // o centro da palma (cursor).
    const segura = gesto === "PINCA" || gesto === "PUNHO" || s.interacao.segurando(id) !== null;
    const dzPonto = (p: PontoMao) => -sinalProfundidade(cfg) * (p.z ?? 0) * 3;
    // Pontos da mão na cena: projetados pela câmera real (AR) ou pelo mapeamento (PC/Cardboard).
    const projetados = s.projetor?.(pts, forma, r.t) ?? null;
    const pontos3d: V3[] = projetados ?? pts.map((p) => mundo(p, dzPonto(p)));
    const media = (idx: number[]): V3 => {
      const m: V3 = [0, 0, 0];
      for (const k of idx) for (let e = 0; e < 3; e++) m[e] += pontos3d[k][e] / idx.length;
      return m;
    };
    const palma = projetados ? media([0, 5, 9, 13, 17]) : mundo(centroPegada(pts));
    const pega = projetados ? (segura ? media([4, 8]) : palma) : mundo(segura ? centroPinca(pts) : centroPegada(pts));
    const pulso = projetados ? pontos3d[0] : mundo(pts[0]);
    const dir: V3 = [pega[0] - pulso[0], pega[1] - pulso[1], pega[2] - pulso[2]];
    const tam = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    // Giro do antebraço: no AR, direto da linha dos nós dos dedos em 3D (convenção do rotation.y).
    const giro = projetados
      ? Math.atan2(-(pontos3d[17][2] - pontos3d[5][2]), pontos3d[17][0] - pontos3d[5][0])
      : giroMao(pts, aspecto, cfg.espelhar);
    // Laser da mão: sai da região entre o polegar e o indicador (estável com a mão aberta ou
    // em pinça) — ou da ponta do indicador, ao apontar — na direção ombro → mão, como o raio
    // das mãos do Meta Quest (lib/apontar.ts). Suavizado para não tremer.
    const origemLaser: V3 = gesto === "APONTAR" ? pontos3d[8] : media([3, 4, 5, 8]);
    const raioBruto = s.cabeca
      ? raioDoOmbro(s.olho, s.cabeca.frente, origemLaser, s.cabeca.metrosPorUnidade)
      : raioDaMao(s.olho, origemLaser);
    const raio = suavizarRaio(s.raios.get(id), raioBruto);
    s.raios.set(id, raio);
    entradas.push({
      id, gesto, pos: pega,
      angulo: anguloMao(pts, aspecto, cfg.espelhar),
      giro,
      // pontas, falanges do meio, nós dos dedos e centro da palma: os pontos que empurram
      contatos: [...PONTOS_CONTATO.map((k) => pontos3d[k]), palma],
      direcao: [dir[0] / tam, dir[1] / tam, dir[2] / tam],
      raio,
    });
    const anterior = s.maos.find((m) => m.id === id);
    visiveis.push({
      id,
      gesto,
      confianca: bruto.confianca,
      forcaPinca: detector.forca,
      razaoPinca: detector.razao,
      segurando: null,
      alvo: null,
      raio,
      pega,
      t: r.t,
      tAnterior: anterior?.t ?? null,
      pontosAnteriores: anterior?.pontos ?? null,
      pegaAnterior: anterior?.pega ?? null,
      pontos: pontos3d,
    });
  });
  for (const id of [...s.filtros.keys()]) if (!usados.has(id)) s.filtros.delete(id);
  for (const id of [...s.pincas.keys()]) if (!usados.has(id)) s.pincas.delete(id);
  for (const id of [...s.suavizadores.keys()]) if (!usados.has(id)) s.suavizadores.delete(id);
  for (const id of [...s.raios.keys()]) if (!usados.has(id)) s.raios.delete(id);

  s.interacao.atualizar(t, 0, entradas, false);
  for (const m of visiveis) {
    m.segurando = s.interacao.segurando(m.id);
    m.alvo = m.segurando ? null : s.interacao.alvoAlcancavel(m.pega)?.id ?? s.interacao.miraDe(m.id);
  }
  s.maos = visiveis;
}

/** FPS de renderização a partir dos instantes dos últimos quadros. */
export function fpsRecente(quadros: number[]): number {
  return quadros.length > 1 ? (1000 * (quadros.length - 1)) / (quadros[quadros.length - 1] - quadros[0]) : 0;
}
