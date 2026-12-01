import type { PontoMao } from "./tipos";

/**
 * Mãos sintéticas (coordenadas de imagem, mão "em pé"): usadas nos testes e no modo de
 * desenvolvimento `?emular=1` (para testar gestos sem câmera).
 * Cada dedo é uma linha a partir da sua base; `esticado` define o comprimento.
 */
export function maoSintetica(opts: {
  esticados: [boolean, boolean, boolean, boolean]; // indicador, médio, anelar, mínimo
  pinca?: boolean;
  cx?: number;
  cy?: number;
  tamanho?: number;
}): PontoMao[] {
  const { esticados, pinca = false, cx = 0.5, cy = 0.7, tamanho = 0.1 } = opts;
  const s = tamanho;
  const p: PontoMao[] = new Array(21);
  p[0] = { x: cx, y: cy };
  const bases = [
    [-0.35, -1.0], // indicador (MCP 5)
    [0, -1.0],     // médio (MCP 9)
    [0.3, -0.95],  // anelar (MCP 13)
    [0.55, -0.85], // mínimo (MCP 17)
  ];
  bases.forEach(([bx, by], d) => {
    const mcp = 5 + 4 * d;
    const comp = esticados[d] ? 1.0 : 0.05;
    const dir = esticados[d] ? -1 : 0.6; // dobrado volta em direção ao pulso
    for (let k = 0; k < 4; k++) {
      const frac = k / 3;
      p[mcp + k] = { x: cx + bx * s, y: cy + (by + dir * comp * frac) * s };
    }
  });
  // polegar
  const pontaPolegar = pinca ? { x: p[8].x + 0.01 * s, y: p[8].y + 0.01 * s } : { x: cx - 0.9 * s, y: cy - 0.6 * s };
  for (let k = 0; k < 4; k++) {
    const frac = (k + 1) / 4;
    p[1 + k] = { x: cx + (pontaPolegar.x - cx) * frac, y: cy + (pontaPolegar.y - cy) * frac };
  }
  return p;
}

export const ABERTA = () => maoSintetica({ esticados: [true, true, true, true] });
export const PUNHO = () => maoSintetica({ esticados: [false, false, false, false] });
export const APONTAR = () => maoSintetica({ esticados: [true, false, false, false] });
export const PINCA = () => maoSintetica({ esticados: [false, true, true, true], pinca: true });
