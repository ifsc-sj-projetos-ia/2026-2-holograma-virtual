import type { PontoMao, V3 } from "./tipos";

/**
 * Mão em METROS no mundo real, alinhada com a imagem da câmera (modo AR).
 *
 * O MediaPipe dá, para cada um dos 21 pontos:
 * - `pontos`: x, y normalizados na imagem (0..1) — onde a mão APARECE;
 * - `mundo` (worldLandmarks): x, y, z em metros em torno do centro da mão — a FORMA real dela
 *   (eixos como os da imagem: x para a direita, y para baixo, z menor = mais perto da câmera).
 *
 * A distância da mão à câmera sai da comparação entre os dois: o quanto a forma real (em
 * metros) precisa ser encolhida para caber no desenho da imagem. Isso usa a projeção da
 * câmera (a mesma da cena), então cada ponto 3D cai exatamente sobre o pixel da mão —
 * a "luva" fica alinhada com a mão real, independentemente do tamanho de cada mão.
 */

/** Projeção (column-major, como `XRView.projectionMatrix`) e pose da câmera no mundo (`XRRigidTransform.matrix`). */
export interface VistaCamera {
  projecao: ArrayLike<number>;
  pose: ArrayLike<number>;
}

/** Limites razoáveis para a mão (braço esticado ~0,7 m; colada ao rosto ~0,1 m). */
export const DIST_MIN = 0.08;
export const DIST_MAX = 1.5;

/** Coordenadas normalizadas do dispositivo (-1..1, y para cima) de um ponto da imagem. */
function ndc(p: PontoMao): [number, number] {
  return [2 * p.x - 1, 1 - 2 * p.y];
}

/**
 * Distância (m) do centro da mão à câmera, por mínimos quadrados entre o desenho 2D e a
 * forma 3D. Robusta ao giro da mão (usa todos os 21 pontos). `null` se não der para estimar.
 */
export function distanciaMao(pontos: readonly PontoMao[], mundo: readonly PontoMao[], projecao: ArrayLike<number>): number | null {
  const n = Math.min(pontos.length, mundo.length);
  if (n < 3) return null;
  const P0 = projecao[0];
  const P5 = projecao[5];
  let mu = 0, mv = 0, mx = 0, my = 0;
  for (let i = 0; i < n; i++) {
    const [u, v] = ndc(pontos[i]);
    mu += u; mv += v; mx += mundo[i].x; my += mundo[i].y;
  }
  mu /= n; mv /= n; mx /= n; my /= n;
  // du ≈ P0·dx/d ;  dv ≈ −P5·dy/d  (y da forma cresce para baixo)  →  k = 1/d
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const [u, v] = ndc(pontos[i]);
    const a = P0 * (mundo[i].x - mx);
    const b = -P5 * (mundo[i].y - my);
    num += (u - mu) * a + (v - mv) * b;
    den += a * a + b * b;
  }
  if (den < 1e-12 || num <= 0) return null;
  const d = den / num;
  return d >= DIST_MIN && d <= DIST_MAX ? d : null;
}

/** Aplica uma matriz 4×4 column-major a um ponto. */
function transformar(m: ArrayLike<number>, x: number, y: number, z: number): V3 {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

/**
 * Os 21 pontos da mão no mundo (metros): cada ponto fica sobre o raio da câmera que passa
 * pelo seu pixel, na distância do centro da mão somada à profundidade relativa do ponto.
 */
export function pontosNoMundo(pontos: readonly PontoMao[], mundo: readonly PontoMao[], vista: VistaCamera): V3[] | null {
  const d = distanciaMao(pontos, mundo, vista.projecao);
  if (d === null) return null;
  const P = vista.projecao;
  const mz = mundo.reduce((s, p) => s + (p.z ?? 0), 0) / mundo.length;
  return pontos.map((p, i) => {
    const [u, v] = ndc(p);
    const di = d + ((mundo[i]?.z ?? mz) - mz);
    // Desprojeção para a câmera (olhando para −z): u = (P0·x + P8·z)/(−z), idem para v.
    const x = (di * (u + P[8])) / P[0];
    const y = (di * (v + P[9])) / P[5];
    return transformar(vista.pose, x, y, -di);
  });
}

/** Inversa de uma transformação rígida com escala uniforme (column-major). */
export function inversaRigida(m: ArrayLike<number>): number[] {
  // M = [sR | t]  →  M⁻¹ = [A | −A·t], com A = (sR)ᵀ / s²  (A_ij = M_ji / s²).
  const s2 = m[0] * m[0] + m[1] * m[1] + m[2] * m[2];
  const M = (linha: number, coluna: number) => m[4 * coluna + linha];
  const A = (i: number, j: number) => M(j, i) / s2;
  const t = [m[12], m[13], m[14]];
  const out = new Array<number>(16).fill(0);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) out[4 * j + i] = A(i, j);
    out[12 + i] = -(A(i, 0) * t[0] + A(i, 1) * t[1] + A(i, 2) * t[2]);
  }
  out[15] = 1;
  return out;
}

export { transformar as aplicarMatriz };
