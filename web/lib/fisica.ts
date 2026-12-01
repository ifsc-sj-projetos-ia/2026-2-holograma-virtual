import type { V3 } from "./tipos";

export interface Limites {
  chao: number;
  teto: number;
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
}

export const LIMITES_PADRAO: Limites = { chao: -1.2, teto: 2.5, xMin: -2.6, xMax: 2.6, zMin: -2, zMax: 1.5 };

export const GRAVIDADE = -9.8 * 0.6; // um pouco mais lenta que a real: fica mais fácil de acompanhar
export const RESTITUICAO = 0.55;     // quanto da velocidade sobra no quique
export const ATRITO_CHAO = 0.85;     // fator por quique na velocidade horizontal
export const AMORTECIMENTO_AR = 0.995;
/** Sem gravidade (espaço, bancada) o objeto solto desliza e para aos poucos, sem cair. */
export const AMORTECIMENTO_FLUTUANDO = 0.975;
export const AMORTECIMENTO_GIRO = 0.98;

export interface CorpoFisico {
  pos: V3;
  vel: V3;
  rot: number;
  velAng: number;
  raio: number;
  escala: number;
}

/**
 * Avança a física de um corpo livre por `dt` segundos (gravidade, ar, quiques nas paredes e no chão).
 * `gravidade` multiplica a da Terra: 1 = normal, 0 = flutua (com amortecimento maior).
 */
export function passoFisica(c: CorpoFisico, dt: number, lim: Limites = LIMITES_PADRAO, gravidade = 1): void {
  const r = c.raio * c.escala;
  c.vel[1] += GRAVIDADE * gravidade * dt;
  const ar = gravidade > 0 ? AMORTECIMENTO_AR : AMORTECIMENTO_FLUTUANDO;
  for (let i = 0; i < 3; i++) {
    c.vel[i] *= ar;
    c.pos[i] += c.vel[i] * dt;
  }
  c.rot += c.velAng * dt;
  c.velAng *= AMORTECIMENTO_GIRO;

  if (c.pos[1] - r < lim.chao) {
    c.pos[1] = lim.chao + r;
    if (c.vel[1] < 0) {
      c.vel[1] = -c.vel[1] * RESTITUICAO;
      if (Math.abs(c.vel[1]) < 0.3) c.vel[1] = 0; // para de quicar
      c.vel[0] *= ATRITO_CHAO;
      c.vel[2] *= ATRITO_CHAO;
      c.velAng *= ATRITO_CHAO;
    }
  }
  if (c.pos[1] + r > lim.teto && c.vel[1] > 0) {
    c.pos[1] = lim.teto - r;
    c.vel[1] = -c.vel[1] * RESTITUICAO;
  }
  const eixos: [number, number, number][] = [
    [0, lim.xMin, lim.xMax],
    [2, lim.zMin, lim.zMax],
  ];
  for (const [i, min, max] of eixos) {
    if (c.pos[i] - r < min && c.vel[i] < 0) {
      c.pos[i] = min + r;
      c.vel[i] = -c.vel[i] * RESTITUICAO;
    } else if (c.pos[i] + r > max && c.vel[i] > 0) {
      c.pos[i] = max - r;
      c.vel[i] = -c.vel[i] * RESTITUICAO;
    }
  }
}
