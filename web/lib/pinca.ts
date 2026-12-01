import type { PontoMao } from "./tipos";

/**
 * Pinça GEOMÉTRICA (como nas mãos do Meta Quest), em vez de classificada pelo modelo:
 * mede a distância entre as pontas do polegar e do indicador, dividida pelo tamanho da mão
 * (pulso → base do dedo médio). Essa razão não depende da distância até a câmera nem do
 * tamanho da mão, e é imediata (não espera o filtro de gestos).
 *
 * Histerese: fecha abaixo de `fechar` e só abre acima de `abrir` (> fechar), para não piscar
 * perto do limite. A "força" (0..1) cresce conforme os dedos se aproximam — o cursor do
 * laser encolhe com ela, como no Quest.
 *
 * Os limiares padrão servem para a maioria das mãos; a calibragem (`calibrarPinca`) os
 * ajusta a cada pessoa.
 */
export interface LimiaresPinca {
  /** razão abaixo da qual a pinça FECHA */
  fechar: number;
  /** razão acima da qual a pinça ABRE (maior que `fechar`) */
  abrir: number;
  /** razão da mão relaxada/aberta: força 0 a partir daqui */
  relaxada: number;
}

export const LIMIARES_PADRAO: LimiaresPinca = { fechar: 0.3, abrir: 0.45, relaxada: 0.9 };

const dist = (a: PontoMao, b: PontoMao) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));

/**
 * Razão polegar–indicador / tamanho da mão. Usa a forma real da mão em metros
 * (worldLandmarks) quando houver; senão, os pontos da imagem corrigidos pela proporção.
 */
export function razaoPinca(pontos: readonly PontoMao[], forma?: readonly PontoMao[], aspecto = 1): number {
  if (forma && forma.length >= 21) {
    const tam = dist(forma[0], forma[9]);
    return tam > 1e-6 ? dist(forma[4], forma[8]) / tam : Infinity;
  }
  const p = (i: number) => ({ x: pontos[i].x * aspecto, y: pontos[i].y });
  const tam = dist(p(0), p(9));
  return tam > 1e-6 ? dist(p(4), p(8)) / tam : Infinity;
}

/** Estado da pinça de uma mão, com histerese. */
export class DetectorPinca {
  fechada = false;
  forca = 0;
  razao = Infinity;

  constructor(public limiares: LimiaresPinca = LIMIARES_PADRAO) {}

  atualizar(razao: number): boolean {
    const { fechar, abrir, relaxada } = this.limiares;
    this.razao = razao;
    if (this.fechada ? razao > abrir : razao < fechar) this.fechada = !this.fechada;
    this.forca = this.fechada ? 1 : Math.max(0, Math.min(1, (relaxada - razao) / (relaxada - fechar)));
    return this.fechada;
  }
}

function quantil(valores: number[], q: number): number {
  const v = [...valores].sort((a, b) => a - b);
  const i = Math.min(v.length - 1, Math.max(0, Math.round(q * (v.length - 1))));
  return v[i];
}

export interface ResultadoCalibragem {
  ok: boolean;
  limiares: LimiaresPinca;
  /** Razão típica com a mão aberta e com a pinça (para mostrar). */
  aberta: number;
  fechada: number;
  /** Folga entre aberta e fechada (quanto maior, mais confiável). */
  separacao: number;
  motivo?: string;
}

/**
 * Calibragem pessoal a partir de leituras com a mão ABERTA e com a PINÇA.
 * Fecha a 30% do caminho entre a pinça típica e a mão aberta, abre a 50% (histerese).
 * Usa quantis (não médias) para ignorar leituras ruins no meio da gravação.
 */
export function calibrarPinca(abertas: number[], fechadas: number[]): ResultadoCalibragem {
  const validas = (v: number[]) => v.filter((x) => Number.isFinite(x));
  const a = validas(abertas);
  const f = validas(fechadas);
  if (a.length < 5 || f.length < 5) {
    return { ok: false, limiares: LIMIARES_PADRAO, aberta: NaN, fechada: NaN, separacao: 0, motivo: "poucas leituras: mantenha a mão visível" };
  }
  const aberta = quantil(a, 0.25); // a mão aberta "mais fechada" que apareceu
  const fechada = quantil(f, 0.75); // a pinça "mais aberta" que apareceu
  const separacao = aberta - fechada;
  if (separacao < 0.2) {
    return { ok: false, limiares: LIMIARES_PADRAO, aberta, fechada, separacao, motivo: "mão aberta e pinça ficaram parecidas: afaste mais o polegar ao abrir" };
  }
  return {
    ok: true,
    aberta,
    fechada,
    separacao,
    limiares: { fechar: fechada + separacao * 0.3, abrir: fechada + separacao * 0.5, relaxada: aberta },
  };
}

const CHAVE = "holograma.pinca";

/** Calibragem salva neste aparelho (a falta de armazenamento não quebra nada). */
export function lerLimiares(): LimiaresPinca {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? "null");
    if (v && v.fechar > 0 && v.abrir > v.fechar && v.relaxada > v.abrir) return v;
  } catch {
    /* sem armazenamento: usa o padrão */
  }
  return LIMIARES_PADRAO;
}

export function salvarLimiares(l: LimiaresPinca | null): void {
  try {
    if (l) localStorage.setItem(CHAVE, JSON.stringify(l));
    else localStorage.removeItem(CHAVE);
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
}
