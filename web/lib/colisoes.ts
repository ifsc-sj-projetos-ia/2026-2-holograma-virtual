import type { V3 } from "./tipos";

/** Corpo esférico para colisões (os objetos são aproximados por esferas). */
export interface Esfera {
  pos: V3;
  vel: V3;
  raio: number;
}

export const RESTITUICAO_OBJETOS = 0.35;
export const RESTITUICAO_MAO = 0.25;
/**
 * A mão só empurra quando se move mais rápido que isto (unidades/s). Chegando devagar,
 * ela atravessa o objeto e pode pegá-lo — como no Meta Quest, onde encostar devagar não
 * derruba o que você quer agarrar, mas um tapa empurra.
 */
export const VELOCIDADE_MIN_EMPURRAO = 0.8;

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Colisão entre duas esferas de mesma massa. Separa as duas e troca a velocidade ao longo
 * da normal (com restituição). `aFixa`: a não se move (ex.: objeto segurado pela mão).
 * Retorna se houve contato.
 */
export function colidirEsferas(a: Esfera, b: Esfera, aFixa = false, e = RESTITUICAO_OBJETOS): boolean {
  const d: V3 = [b.pos[0] - a.pos[0], b.pos[1] - a.pos[1], b.pos[2] - a.pos[2]];
  const dist = Math.hypot(d[0], d[1], d[2]);
  const minimo = a.raio + b.raio;
  if (dist >= minimo) return false;
  const n: V3 = dist > 1e-9 ? [d[0] / dist, d[1] / dist, d[2] / dist] : [0, 1, 0];
  const pen = minimo - dist;
  // separa (a fixa empurra só b)
  const fa = aFixa ? 0 : 0.5;
  const fb = aFixa ? 1 : 0.5;
  for (let i = 0; i < 3; i++) {
    a.pos[i] -= n[i] * pen * fa;
    b.pos[i] += n[i] * pen * fb;
  }
  const vRel = dot([b.vel[0] - a.vel[0], b.vel[1] - a.vel[1], b.vel[2] - a.vel[2]], n);
  if (vRel < 0) {
    const j = aFixa ? -(1 + e) * vRel : (-(1 + e) * vRel) / 2;
    for (let i = 0; i < 3; i++) {
      if (!aFixa) a.vel[i] -= j * n[i];
      b.vel[i] += j * n[i];
    }
  }
  return true;
}

/**
 * Um ponto da mão (ponta de dedo ou palma) empurra um objeto, como um corpo cinemático:
 * a mão não é afetada. Só age se a mão estiver rápida o suficiente.
 */
export function empurrarPorMao(obj: Esfera, ponto: V3, velMao: V3, raioPonto: number): boolean {
  if (Math.hypot(velMao[0], velMao[1], velMao[2]) < VELOCIDADE_MIN_EMPURRAO) return false;
  return colidirEsferas({ pos: [...ponto] as V3, vel: velMao, raio: raioPonto }, obj, true, RESTITUICAO_MAO);
}
