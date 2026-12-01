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

/**
 * Empurrão com VARREDURA (evita "tunelamento"): o ponto da mão foi de `a` até `b` em `dt`
 * segundos. Toda esfera que ficou no caminho — a cápsula de raio `raioPonto` em torno do
 * segmento a→b — é empurrada para fora: de lado, se foi atingida de raspão; para a frente
 * da mão, se estava bem no caminho. Sem isso, uma mão rápida (que pula 10–30 cm entre
 * duas detecções) atravessa as bolinhas que estavam no meio do trajeto.
 */
export function empurrarVarredura(obj: Esfera, a: V3, b: V3, dt: number, raioPonto: number): boolean {
  const ab: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const comp = Math.hypot(ab[0], ab[1], ab[2]);
  const passo = Math.max(dt, 1e-3);
  if (comp / passo < VELOCIDADE_MIN_EMPURRAO) return false;
  const dir: V3 = [ab[0] / comp, ab[1] / comp, ab[2] / comp];
  const ap: V3 = [obj.pos[0] - a[0], obj.pos[1] - a[1], obj.pos[2] - a[2]];
  const s = Math.max(0, Math.min(comp, dot(ap, dir))); // projeção no segmento
  const c: V3 = [a[0] + dir[0] * s, a[1] + dir[1] * s, a[2] + dir[2] * s];
  const d: V3 = [obj.pos[0] - c[0], obj.pos[1] - c[1], obj.pos[2] - c[2]];
  const dist = Math.hypot(d[0], d[1], d[2]);
  const minimo = obj.raio + raioPonto;
  if (dist >= minimo) return false;

  // Normal no PRIMEIRO contato: onde, ao longo do trajeto, a esfera da mão encostou na
  // bolinha. Inclui a componente "para a frente" do golpe (num raspão, a normal de
  // separação seria perpendicular ao movimento e não transferiria velocidade).
  const sContato = s - Math.sqrt(Math.max(0, minimo * minimo - dist * dist));
  const hc: V3 = [a[0] + dir[0] * sContato, a[1] + dir[1] * sContato, a[2] + dir[2] * sContato];
  const dc: V3 = [obj.pos[0] - hc[0], obj.pos[1] - hc[1], obj.pos[2] - hc[2]];
  const distC = Math.hypot(dc[0], dc[1], dc[2]);
  const n: V3 = distC > 1e-9 ? [dc[0] / distC, dc[1] / distC, dc[2] / distC] : dir;

  if (dist > minimo * 0.5) {
    // raspão: sai de lado, para fora da cápsula
    for (let i = 0; i < 3; i++) obj.pos[i] = c[i] + (d[i] / dist) * minimo;
  } else {
    // no caminho: vai para a frente da posição final da mão, mantendo o desvio lateral
    for (let i = 0; i < 3; i++) obj.pos[i] = b[i] + dir[i] * minimo + d[i];
  }
  const vMao: V3 = [ab[0] / passo, ab[1] / passo, ab[2] / passo];
  const vRel = dot([obj.vel[0] - vMao[0], obj.vel[1] - vMao[1], obj.vel[2] - vMao[2]], n);
  if (vRel < 0) for (let i = 0; i < 3; i++) obj.vel[i] -= (1 + RESTITUICAO_MAO) * vRel * n[i];
  return true;
}
