import type { V3 } from "./tipos";

/**
 * Predição linear ("dead reckoning"): a detecção chega com atraso e a ~15 Hz, mas a tela
 * desenha a 60 FPS. Em vez de interpolar até a última leitura (o que soma atraso), a mão
 * é desenhada onde ela deve estar AGORA, extrapolando a velocidade entre as duas últimas
 * leituras.
 *
 * - `limite`: no máximo extrapola o equivalente a um intervalo entre leituras (evita
 *   que a mão "voe" se a detecção engasgar).
 * - `amortecimento` (< 1): extrapola um pouco menos que a velocidade medida, para
 *   reduzir o "passar do ponto" quando a mão freia.
 */
export const LIMITE_PREDICAO = 1;
// 0,5: prevê metade do movimento. Com 0,8 a mão "passava do ponto" e voltava a cada
// detecção (efeito serrote), o que parecia travar.
export const AMORTECIMENTO_PREDICAO = 0.5;

export function fatorPredicao(agora: number, t1: number, t0: number | null): number {
  if (t0 === null || t1 <= t0) return 0;
  const f = (agora - t1) / (t1 - t0);
  return Math.max(0, Math.min(LIMITE_PREDICAO, f)) * AMORTECIMENTO_PREDICAO;
}

/** p1 + (p1 - p0) * fator, escrito em `saida` (evita alocação a cada quadro). */
export function extrapolar(p1: V3, p0: V3 | null, fator: number, saida: V3): V3 {
  for (let i = 0; i < 3; i++) saida[i] = p0 ? p1[i] + (p1[i] - p0[i]) * fator : p1[i];
  return saida;
}

/**
 * Segue um alvo de forma contínua: a cada quadro anda uma fração do caminho
 * (decaimento exponencial, independente do FPS). Evita que a mão salte quando chega
 * uma detecção nova. `taxa` = 30/s ≈ 33 ms de constante de tempo.
 * Saltos maiores que `salto` (mão reapareceu em outro lugar) são aplicados direto.
 */
export class SeguidorSuave {
  pos: V3 | null = null;

  constructor(private taxa = 30, private salto = 1.5) {}

  seguir(alvo: V3, dt: number): V3 {
    if (!this.pos || Math.hypot(alvo[0] - this.pos[0], alvo[1] - this.pos[1], alvo[2] - this.pos[2]) > this.salto) {
      this.pos = [alvo[0], alvo[1], alvo[2]];
      return this.pos;
    }
    const k = 1 - Math.exp(-this.taxa * Math.min(dt, 0.1));
    for (let i = 0; i < 3; i++) this.pos[i] += (alvo[i] - this.pos[i]) * k;
    return this.pos;
  }

  reiniciar(): void {
    this.pos = null;
  }
}
