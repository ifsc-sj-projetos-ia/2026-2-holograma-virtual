import { MEDIO_MCP, PULSO, type PontoMao } from "./tipos";

/** Versão das features. Precisa ser idêntica à de `src/holograma/normalizacao.py`. */
export const VERSAO_FEATURES = "2d-v1";

/**
 * Converte os 21 pontos da mão em 42 features (x0, y0, x1, y1, ...), invariantes a
 * posição e escala. Só x e y são usados, porque a base HaGRID não tem z.
 *
 * 1. Proporção: x e y vão para pixels (x * largura, y * altura).
 * 2. Translação: o pulso vira a origem.
 * 3. Escala: divide pela distância pulso → base do dedo médio.
 *
 * A lateralidade (mão esquerda × direita) NÃO é normalizada aqui: o modelo é treinado
 * com cópias espelhadas, e por isso funciona com as duas mãos.
 * Retorna null se a mão for degenerada.
 */
export function features2d(pontos: readonly PontoMao[], largura: number, altura: number): Float64Array | null {
  if (pontos.length !== 21) return null;
  const x0 = pontos[PULSO].x * largura;
  const y0 = pontos[PULSO].y * altura;
  const dx = pontos[MEDIO_MCP].x * largura - x0;
  const dy = pontos[MEDIO_MCP].y * altura - y0;
  const escala = Math.hypot(dx, dy);
  if (!(escala > 1e-9)) return null;
  const saida = new Float64Array(42);
  for (let i = 0; i < 21; i++) {
    saida[2 * i] = (pontos[i].x * largura - x0) / escala;
    saida[2 * i + 1] = (pontos[i].y * altura - y0) / escala;
  }
  return saida;
}

/** Distância entre dois pontos já normalizados (índices de landmark). */
export function distancia(f: Float64Array, a: number, b: number): number {
  return Math.hypot(f[2 * a] - f[2 * b], f[2 * a + 1] - f[2 * b + 1]);
}
