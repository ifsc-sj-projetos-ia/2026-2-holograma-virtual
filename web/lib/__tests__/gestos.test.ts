import { describe, expect, it } from "vitest";
import { FiltroGesto } from "../estabilidade";
import { classificarMLP, preverMLP, validarModelo, type ModeloMLP } from "../mlp";
import { features2d } from "../normalizacao";
import { classificarPorRegra } from "../regras";
import { ABERTA, APONTAR, maoSintetica, PINCA, PUNHO } from "./maos";

describe("features2d", () => {
  it("põe o pulso na origem e a base do dedo médio a distância 1", () => {
    const f = features2d(ABERTA(), 640, 480)!;
    expect(f).toHaveLength(42);
    expect(f[0]).toBeCloseTo(0);
    expect(f[1]).toBeCloseTo(0);
    expect(Math.hypot(f[18], f[19])).toBeCloseTo(1);
  });

  it("não muda com posição nem tamanho da mão", () => {
    const a = features2d(maoSintetica({ esticados: [true, false, true, false], cx: 0.3, tamanho: 0.08 }), 640, 480)!;
    const b = features2d(maoSintetica({ esticados: [true, false, true, false], cx: 0.6, tamanho: 0.15 }), 640, 480)!;
    a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));
  });

  it("devolve null para mão degenerada ou incompleta", () => {
    expect(features2d(Array(21).fill({ x: 0.5, y: 0.5 }), 640, 480)).toBeNull();
    expect(features2d(ABERTA().slice(0, 20), 640, 480)).toBeNull();
  });
});

describe("baseline por regras", () => {
  const casos = [
    ["ABERTA", ABERTA],
    ["PUNHO", PUNHO],
    ["APONTAR", APONTAR],
    ["PINCA", PINCA],
  ] as const;
  it.each(casos)("reconhece %s", (esperado, mao) => {
    expect(classificarPorRegra(features2d(mao(), 640, 480)!).gesto).toBe(esperado);
  });
});

describe("MLP", () => {
  // 2 entradas -> 2 ocultas (relu) -> 2 classes; pesos escolhidos à mão.
  const modelo: ModeloMLP = {
    versao_features: "2d-v1",
    classes: ["ABERTA", "PUNHO"],
    media: [1, 0],
    escala: [2, 1],
    camadas: [
      { pesos: [[1, -1], [0, 1]], vies: [0, 0], ativacao: "relu" },
      { pesos: [[2, 0], [0, 2]], vies: [0, 0], ativacao: "softmax" },
    ],
  };

  it("calcula como o scikit-learn (padroniza, relu, softmax)", () => {
    // x = [5, 1] -> padronizado [2, 1] -> oculta relu([2, -1]) = [2, 0] -> logits [4, 0]
    const p = preverMLP(modelo, [5, 1]);
    expect(p[0]).toBeCloseTo(Math.exp(4) / (Math.exp(4) + 1), 10);
    expect(p[0] + p[1]).toBeCloseTo(1, 12);
    expect(classificarMLP(modelo, [5, 1]).gesto).toBe("ABERTA");
  });

  it("rejeita modelo com versão de features diferente", () => {
    expect(() => validarModelo({ ...modelo, versao_features: "3d" })).toThrow();
    expect(() => validarModelo(modelo)).not.toThrow();
  });
});

describe("FiltroGesto", () => {
  it("ignora um quadro isolado", () => {
    const f = new FiltroGesto(5, 3);
    for (let i = 0; i < 5; i++) f.atualizar("PUNHO");
    expect(f.atualizar("ABERTA")).toBe("PUNHO");
    expect(f.atualizar("PUNHO")).toBe("PUNHO");
  });

  it("muda quando o novo gesto se mantém", () => {
    const f = new FiltroGesto(5, 3);
    for (let i = 0; i < 5; i++) f.atualizar("PUNHO");
    f.atualizar("ABERTA");
    f.atualizar("ABERTA");
    expect(f.atualizar("ABERTA")).toBe("ABERTA");
  });
});
