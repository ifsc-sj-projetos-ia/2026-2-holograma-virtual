import { describe, expect, it } from "vitest";

import { calibrarPinca, DetectorPinca, LIMIARES_PADRAO, razaoPinca } from "../pinca";
import { maoSintetica } from "../maoSintetica";

describe("razaoPinca", () => {
  it("pinça (polegar no indicador) tem razão pequena; mão aberta, grande", () => {
    const pinca = maoSintetica({ esticados: [false, true, true, true], pinca: true });
    const aberta = maoSintetica({ esticados: [true, true, true, true] });
    expect(razaoPinca(pinca)).toBeLessThan(LIMIARES_PADRAO.fechar);
    expect(razaoPinca(aberta)).toBeGreaterThan(LIMIARES_PADRAO.relaxada);
  });

  it("não depende do tamanho da mão na imagem (perto ou longe da câmera)", () => {
    const perto = maoSintetica({ esticados: [true, true, true, true], tamanho: 0.2 });
    const longe = maoSintetica({ esticados: [true, true, true, true], tamanho: 0.06 });
    expect(razaoPinca(perto)).toBeCloseTo(razaoPinca(longe), 5);
  });

  it("usa a forma real em metros quando houver", () => {
    const forma = maoSintetica({ esticados: [true, true, true, true] }).map((p) => ({ x: p.x * 0.5, y: p.y * 0.5, z: 0 }));
    expect(razaoPinca([], forma)).toBeCloseTo(razaoPinca(maoSintetica({ esticados: [true, true, true, true] })), 5);
  });
});

describe("DetectorPinca (histerese)", () => {
  it("fecha abaixo de `fechar`, só abre acima de `abrir`; não pisca no meio", () => {
    const d = new DetectorPinca({ fechar: 0.3, abrir: 0.45, relaxada: 0.9 });
    expect(d.atualizar(0.6)).toBe(false);
    expect(d.atualizar(0.35)).toBe(false); // entre os limiares, ainda aberta
    expect(d.atualizar(0.25)).toBe(true);
    expect(d.atualizar(0.4)).toBe(true); // entre os limiares, continua fechada
    expect(d.atualizar(0.5)).toBe(false);
  });

  it("a força cresce conforme os dedos se aproximam", () => {
    const d = new DetectorPinca({ fechar: 0.3, abrir: 0.45, relaxada: 0.9 });
    d.atualizar(0.9);
    expect(d.forca).toBeCloseTo(0);
    d.atualizar(0.6);
    expect(d.forca).toBeCloseTo(0.5);
    d.atualizar(0.2);
    expect(d.forca).toBe(1);
  });
});

describe("calibrarPinca", () => {
  it("põe os limiares entre a pinça e a mão aberta da pessoa (com histerese)", () => {
    const abertas = Array.from({ length: 30 }, (_, i) => 1.0 + (i % 5) * 0.02);
    const fechadas = Array.from({ length: 30 }, (_, i) => 0.12 + (i % 5) * 0.01);
    const r = calibrarPinca(abertas, fechadas);
    expect(r.ok).toBe(true);
    expect(r.limiares.fechar).toBeGreaterThan(r.fechada);
    expect(r.limiares.abrir).toBeGreaterThan(r.limiares.fechar);
    expect(r.limiares.relaxada).toBeGreaterThan(r.limiares.abrir);
    expect(r.limiares.relaxada).toBeLessThanOrEqual(r.aberta + 1e-9);
  });

  it("mão de criança (razões diferentes) ganha limiares próprios", () => {
    const adulto = calibrarPinca(Array(20).fill(1.0), Array(20).fill(0.15));
    const crianca = calibrarPinca(Array(20).fill(0.7), Array(20).fill(0.2));
    expect(crianca.limiares.fechar).not.toBeCloseTo(adulto.limiares.fechar);
  });

  it("recusa leituras insuficientes ou parecidas demais", () => {
    expect(calibrarPinca([1, 1], [0.1]).ok).toBe(false);
    expect(calibrarPinca(Array(20).fill(0.4), Array(20).fill(0.3)).ok).toBe(false);
  });
});
