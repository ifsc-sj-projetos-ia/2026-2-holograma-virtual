import type { V3 } from "./tipos";

/**
 * Filtro "One Euro" (Casiez et al., 2012): suaviza bastante quando a mão está quase
 * parada (tira o tremor) e quase nada quando ela se move rápido (não atrasa o arremesso).
 *
 * - `minCorte` (Hz): menor = mais suave quando parado.
 * - `beta`: maior = reage mais rápido em movimentos rápidos.
 */
export class FiltroUmEuro {
  private x: number | null = null;
  private dx = 0;
  private t: number | null = null;

  constructor(private minCorte = 1.2, private beta = 0.6, private corteDerivada = 1.0) {}

  private static alfa(corte: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * corte);
    return 1 / (1 + tau / dt);
  }

  filtrar(valor: number, t: number): number {
    if (this.x === null || this.t === null || t <= this.t) {
      this.x = valor;
      this.t = t;
      return valor;
    }
    const dt = t - this.t;
    this.t = t;
    const dxBruto = (valor - this.x) / dt;
    this.dx += FiltroUmEuro.alfa(this.corteDerivada, dt) * (dxBruto - this.dx);
    const corte = this.minCorte + this.beta * Math.abs(this.dx);
    this.x += FiltroUmEuro.alfa(corte, dt) * (valor - this.x);
    return this.x;
  }
}

/** Um filtro por eixo de um ponto 3D. */
export class SuavizadorV3 {
  private eixos: [FiltroUmEuro, FiltroUmEuro, FiltroUmEuro];

  // Ajustado para baixa latência (versão anterior, 1,2 / 0,6 / 0,6 Hz, deixava a mão atrasada).
  constructor(minCorte = 2.5, beta = 1.5, minCorteZ = 1.2) {
    // A profundidade vem do tamanho da mão e é bem mais ruidosa: suaviza mais.
    this.eixos = [new FiltroUmEuro(minCorte, beta), new FiltroUmEuro(minCorte, beta), new FiltroUmEuro(minCorteZ, beta)];
  }

  filtrar(p: V3, t: number): V3 {
    return [this.eixos[0].filtrar(p[0], t), this.eixos[1].filtrar(p[1], t), this.eixos[2].filtrar(p[2], t)];
  }
}
