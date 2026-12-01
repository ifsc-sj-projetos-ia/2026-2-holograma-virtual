import type { V3 } from "./tipos";

/**
 * "Apontar para aprender": ☝️ sobre um objeto mostra o nome e uma curiosidade.
 *
 * O raio sai do OLHO (câmera da cena) e passa pela ponta do indicador: quem aponta "cobre"
 * o objeto com a ponta do dedo. (O raio do próprio dedo não serve: o gesto APONTAR
 * treinado é o indicador para cima — apontaria para o teto — e a profundidade relativa
 * dos dedos é ruidosa.)
 */
export interface Raio {
  origem: V3;
  dir: V3; // unitário
}

export interface Alvo {
  id: string;
  pos: V3;
  raio: number;
}

/** Folga: o alvo "pega" um pouco além do raio de colisão (apontar com precisão é difícil). */
export const FOLGA_ALVO = 1.25;
/** Tempo apontando (☝️) para o mesmo alvo até selecionar (evita piscar ao passar o dedo). */
export const TEMPO_SELECAO = 0.4;
/** Tempo com a MIRA da mão livre parada num objeto até mostrar a informação (sem gesto especial). */
export const TEMPO_MIRA_INFO = 1.0;
/** Quanto tempo o cartão fica visível depois de deixar de apontar. */
export const DURACAO_INFO = 6;

/** Raio do olho passando pela ponta do dedo. */
export function raioDoOlhar(olho: V3, ponta: V3): Raio {
  const d: V3 = [ponta[0] - olho[0], ponta[1] - olho[1], ponta[2] - olho[2]];
  const n = Math.hypot(d[0], d[1], d[2]) || 1;
  return { origem: ponta, dir: [d[0] / n, d[1] / n, d[2] / n] };
}

/**
 * Ombro virtual (em unidades da cena, a partir da mão): atrás (na direção do olho), abaixo e
 * para fora. ≈ 18 cm, 11 cm e 9 cm no AR (1 unidade ≈ 20 cm).
 */
export const OMBRO = { atras: 0.9, abaixo: 0.55, fora: 0.45 };

/**
 * Laser da mão como no Meta Quest: sai da mão na direção ombro → mão. Ao contrário do raio
 * do olhar (que passa "por trás" da mão e não aparece na tela), este feixe fica inclinado —
 * sobe e converge à frente — e é visível. Ele mira sobretudo pela POSIÇÃO da mão, que o
 * rastreamento estima melhor que a rotação.
 */
export function raioDaMao(olho: V3, mao: V3): Raio {
  // eixos a partir de quem olha: "atrás" (da mão para o olho, no plano horizontal) e "lado"
  let ax = olho[0] - mao[0];
  let az = olho[2] - mao[2];
  const n = Math.hypot(ax, az) || 1;
  [ax, az] = [ax / n, az / n];
  const lado: V3 = [az, 0, -ax]; // perpendicular, para a direita de quem olha
  const sinal = (mao[0] - olho[0]) * lado[0] + (mao[2] - olho[2]) * lado[2] >= 0 ? 1 : -1;
  const ombro: V3 = [
    mao[0] + ax * OMBRO.atras + lado[0] * OMBRO.fora * sinal,
    mao[1] - OMBRO.abaixo,
    mao[2] + az * OMBRO.atras + lado[2] * OMBRO.fora * sinal,
  ];
  const d: V3 = [mao[0] - ombro[0], mao[1] - ombro[1], mao[2] - ombro[2]];
  const m = Math.hypot(d[0], d[1], d[2]) || 1;
  return { origem: mao, dir: [d[0] / m, d[1] / m, d[2] / m] };
}

/**
 * Ombro a partir da CABEÇA (em metros): ao lado e um pouco atrás dos olhos, quase na altura
 * deles. No celular a mão precisa ficar à frente do rosto para a câmera vê-la — com um ombro
 * mais baixo (como no Quest, ~20 cm abaixo) o raio subiria. Assim o laser segue quase a
 * linha do olhar (mira o que a mão "cobre"), convergindo um pouco para o centro, e fica
 * visível por sair inclinado da mão.
 */
export const OMBRO_CABECA = { lado: 0.16, atras: 0.12, abaixo: 0.04 };

/**
 * Laser com a pose real da cabeça (modo Celular/AR): do ombro estimado, passando pela mão.
 * `frente`: direção do olhar; `metrosPorUnidade`: escala da cena.
 */
export function raioDoOmbro(olho: V3, frente: V3, mao: V3, metrosPorUnidade: number): Raio {
  // "lado" = direita de quem olha; "frente" só no plano horizontal
  let fx = frente[0];
  let fz = frente[2];
  const n = Math.hypot(fx, fz) || 1;
  [fx, fz] = [fx / n, fz / n];
  const lado: V3 = [-fz, 0, fx];
  const sinal = (mao[0] - olho[0]) * lado[0] + (mao[2] - olho[2]) * lado[2] >= 0 ? 1 : -1;
  const l = (OMBRO_CABECA.lado / metrosPorUnidade) * sinal;
  const a = OMBRO_CABECA.atras / metrosPorUnidade;
  const ombro: V3 = [
    olho[0] + lado[0] * l - fx * a,
    olho[1] - OMBRO_CABECA.abaixo / metrosPorUnidade,
    olho[2] + lado[2] * l - fz * a,
  ];
  const d: V3 = [mao[0] - ombro[0], mao[1] - ombro[1], mao[2] - ombro[2]];
  const m = Math.hypot(d[0], d[1], d[2]) || 1;
  return { origem: mao, dir: [d[0] / m, d[1] / m, d[2] / m] };
}

/**
 * Suavização exponencial do laser (origem e direção): tira o tremor da detecção sem deixar
 * o laser "arrastado". `fator` = quanto da leitura nova entra a cada detecção.
 */
export function suavizarRaio(anterior: Raio | undefined, novo: Raio, fator = 0.45): Raio {
  if (!anterior) return novo;
  const o = anterior.origem.map((v, i) => v + (novo.origem[i] - v) * fator) as V3;
  const d = anterior.dir.map((v, i) => v + (novo.dir[i] - v) * fator) as V3;
  const n = Math.hypot(d[0], d[1], d[2]) || 1;
  return { origem: o, dir: [d[0] / n, d[1] / n, d[2] / n] };
}

/** O alvo mais próximo atingido pelo raio (interseção raio × esfera), ou null. */
export function raioAtinge(raio: Raio, alvos: readonly Alvo[], folga = FOLGA_ALVO): { id: string; t: number } | null {
  let melhor: { id: string; t: number } | null = null;
  for (const a of alvos) {
    const oc: V3 = [a.pos[0] - raio.origem[0], a.pos[1] - raio.origem[1], a.pos[2] - raio.origem[2]];
    const t = oc[0] * raio.dir[0] + oc[1] * raio.dir[1] + oc[2] * raio.dir[2]; // projeção no raio
    const r = a.raio * folga;
    const d2 = oc[0] * oc[0] + oc[1] * oc[1] + oc[2] * oc[2] - t * t; // distância² do centro ao raio
    if (d2 > r * r) continue;
    const entrada = t - Math.sqrt(r * r - d2);
    if (entrada < -r) continue; // atrás da ponta do dedo
    if (!melhor || entrada < melhor.t) melhor = { id: a.id, t: entrada };
  }
  return melhor;
}

/**
 * Cone da mira inteligente: AO APONTAR (☝️), o laser "gruda" no objeto mais próximo da
 * direção dele até este ângulo. Com a mão aberta não há magnetismo (só o que o raio atinge).
 */
export const ANGULO_MIRA = (12 * Math.PI) / 180;

/**
 * Mira inteligente (magnetismo, como o cone de tolerância das mãos do Quest): primeiro o que
 * o raio atinge de fato; se nada, o alvo cuja direção (descontado o tamanho dele) fica mais
 * perto da direção do raio, dentro de `anguloMax`. `direto` diz se o raio atingiu mesmo.
 */
export function miraInteligente(
  raio: Raio, alvos: readonly Alvo[], anguloMax = ANGULO_MIRA, folga = 1,
): { id: string; t: number; direto: boolean } | null {
  const hit = raioAtinge(raio, alvos, folga);
  if (hit) return { ...hit, direto: true };
  let melhor: { id: string; t: number; direto: boolean } | null = null;
  let melhorAng = anguloMax;
  for (const a of alvos) {
    const v: V3 = [a.pos[0] - raio.origem[0], a.pos[1] - raio.origem[1], a.pos[2] - raio.origem[2]];
    const d = Math.hypot(v[0], v[1], v[2]);
    if (d < 1e-6) continue;
    const cos = (v[0] * raio.dir[0] + v[1] * raio.dir[1] + v[2] * raio.dir[2]) / d;
    if (cos <= 0) continue; // atrás da mão
    const ang = Math.acos(Math.min(1, cos)) - Math.asin(Math.min(1, a.raio / d)); // até a borda do alvo
    if (ang < melhorAng) {
      melhorAng = ang;
      melhor = { id: a.id, t: d, direto: false };
    }
  }
  return melhor;
}

/**
 * Seleção por permanência: o mesmo alvo por `tempo` segundos seleciona. A seleção fica
 * até outro alvo ser selecionado ou passar `duracao` segundos sem apontar para ela.
 */
export class Permanencia {
  private candidato: string | null = null;
  private desde = 0;
  selecionado: string | null = null;
  private vistoEm = 0;

  constructor(private tempo = TEMPO_SELECAO, private duracao = DURACAO_INFO) {}

  /**
   * `alvo`: o que está sendo apontado agora (null = nada). `tempo`: quanto segurar para
   * selecionar (☝️ apontar é mais rápido que só passar a mira). Devolve o progresso (0..1).
   */
  atualizar(t: number, alvo: string | null, tempo = this.tempo): number {
    if (alvo !== this.candidato) {
      this.candidato = alvo;
      this.desde = t;
    }
    if (alvo && alvo === this.selecionado) this.vistoEm = t;
    if (alvo && t - this.desde >= tempo && alvo !== this.selecionado) {
      this.selecionado = alvo;
      this.vistoEm = t;
    }
    if (this.selecionado && t - this.vistoEm > this.duracao) this.selecionado = null;
    return alvo ? Math.min(1, (t - this.desde) / tempo) : 0;
  }

  limpar(): void {
    this.candidato = null;
    this.selecionado = null;
  }
}
