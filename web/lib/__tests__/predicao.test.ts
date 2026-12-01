import { describe, expect, it } from "vitest";
import { AMORTECIMENTO_PREDICAO, extrapolar, fatorPredicao, SeguidorSuave } from "../predicao";
import type { V3 } from "../tipos";

describe("predição da mão entre detecções", () => {
  it("sem leitura anterior, fica na última posição", () => {
    expect(fatorPredicao(120, 100, null)).toBe(0);
    expect(extrapolar([1, 2, 3], null, 0.5, [0, 0, 0])).toEqual([1, 2, 3]);
  });

  it("extrapola na direção do movimento, proporcional ao tempo desde a leitura", () => {
    // leituras em t=0 (x=0) e t=60 ms (x=0,6): velocidade de 10 unidades/s
    const f = fatorPredicao(90, 60, 0); // 30 ms depois = meio intervalo
    expect(f).toBeCloseTo(0.5 * AMORTECIMENTO_PREDICAO);
    const p = extrapolar([0.6, 0, 0], [0, 0, 0], f, [0, 0, 0] as V3);
    expect(p[0]).toBeCloseTo(0.6 + 0.3 * AMORTECIMENTO_PREDICAO);
  });

  it("não extrapola mais que um intervalo se a detecção atrasar", () => {
    expect(fatorPredicao(1000, 60, 0)).toBeCloseTo(AMORTECIMENTO_PREDICAO);
  });
});

describe("SeguidorSuave", () => {
  it("não salta quando o alvo muda: anda uma fração por quadro e converge", () => {
    const s = new SeguidorSuave(30);
    s.seguir([0, 0, 0], 1 / 60);
    const p1 = s.seguir([0.3, 0, 0], 1 / 60)[0];
    expect(p1).toBeGreaterThan(0);
    expect(p1).toBeLessThan(0.3);
    let p = 0;
    for (let i = 0; i < 30; i++) p = s.seguir([0.3, 0, 0], 1 / 60)[0];
    expect(p).toBeCloseTo(0.3, 3);
  });

  it("o resultado independe do FPS", () => {
    const a = new SeguidorSuave(30);
    const b = new SeguidorSuave(30);
    a.seguir([0, 0, 0], 0);
    b.seguir([0, 0, 0], 0);
    for (let i = 0; i < 6; i++) a.seguir([1, 0, 0], 1 / 120);
    for (let i = 0; i < 3; i++) b.seguir([1, 0, 0], 1 / 60);
    expect(a.pos![0]).toBeCloseTo(b.pos![0], 6);
  });

  it("aplica direto um salto grande (mão reapareceu longe)", () => {
    const s = new SeguidorSuave(30, 1.5);
    s.seguir([0, 0, 0], 1 / 60);
    expect(s.seguir([3, 0, 0], 1 / 60)).toEqual([3, 0, 0]);
  });
});
