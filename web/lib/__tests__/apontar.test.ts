import { describe, expect, it } from "vitest";

import { miraInteligente, Permanencia, raioAtinge, raioDaMao, raioDoOlhar, raioDoOmbro, suavizarRaio, type Alvo } from "../apontar";

const ALVOS: Alvo[] = [
  { id: "perto", pos: [0, 0, -2], raio: 0.3 },
  { id: "longe", pos: [0, 0, -5], raio: 0.3 },
  { id: "lado", pos: [2, 0, -2], raio: 0.3 },
];

describe("raioAtinge", () => {
  it("acerta o alvo mais próximo na direção do raio", () => {
    expect(raioAtinge({ origem: [0, 0, 0], dir: [0, 0, -1] }, ALVOS)?.id).toBe("perto");
  });

  it("erra quando o raio passa longe", () => {
    expect(raioAtinge({ origem: [0, 0, 0], dir: [0, 1, 0] }, ALVOS)).toBeNull();
  });

  it("ignora alvos atrás da ponta do dedo", () => {
    expect(raioAtinge({ origem: [0, 0, -3], dir: [0, 0, -1] }, ALVOS)?.id).toBe("longe");
  });

  it("raio do olhar: do olho, passando pela ponta do dedo", () => {
    const r = raioDoOlhar([0, 0, 5], [1, 0, 3]);
    expect(Math.hypot(...r.dir)).toBeCloseTo(1);
    expect(raioAtinge(r, [{ id: "x", pos: [2, 0, 1], raio: 0.2 }])?.id).toBe("x");
  });
});

describe("Permanencia", () => {
  it("só seleciona depois de apontar 0,4 s para o mesmo alvo", () => {
    const p = new Permanencia(0.4, 6);
    p.atualizar(0, "a");
    p.atualizar(0.2, "a");
    expect(p.selecionado).toBeNull();
    expect(p.atualizar(0.45, "a")).toBe(1);
    expect(p.selecionado).toBe("a");
  });

  it("passar por um alvo rápido não seleciona; trocar de alvo recomeça", () => {
    const p = new Permanencia(0.4, 6);
    p.atualizar(0, "a");
    p.atualizar(0.3, "b");
    p.atualizar(0.5, "b");
    expect(p.selecionado).toBeNull();
    p.atualizar(0.75, "b");
    expect(p.selecionado).toBe("b");
  });

  it("a seleção some depois de um tempo sem apontar", () => {
    const p = new Permanencia(0.4, 6);
    p.atualizar(0, "a");
    p.atualizar(0.5, "a");
    p.atualizar(3, null);
    expect(p.selecionado).toBe("a");
    p.atualizar(7, null);
    expect(p.selecionado).toBeNull();
  });
});

describe("raioDaMao (laser estilo Quest)", () => {
  const OLHO: [number, number, number] = [0, 0.7, 5.2];

  it("sai da mão para a frente e para cima (visível, não colinear com o olhar)", () => {
    const r = raioDaMao(OLHO, [0.8, 0.3, 1]);
    expect(r.origem).toEqual([0.8, 0.3, 1]);
    expect(r.dir[2]).toBeLessThan(0); // para dentro da cena
    expect(r.dir[1]).toBeGreaterThan(0); // subindo
    const olhar = [0.8 - OLHO[0], 0.3 - OLHO[1], 1 - OLHO[2]];
    const n = Math.hypot(...olhar);
    const cos = (r.dir[0] * olhar[0] + r.dir[1] * olhar[1] + r.dir[2] * olhar[2]) / n;
    expect(cos).toBeLessThan(0.95);
  });

  it("as mãos direita e esquerda convergem para o centro", () => {
    const dir = raioDaMao(OLHO, [0.8, 0.3, 1]);
    const esq = raioDaMao(OLHO, [-0.8, 0.3, 1]);
    expect(dir.dir[0]).toBeLessThan(0);
    expect(esq.dir[0]).toBeGreaterThan(0);
  });
});

describe("raioDoOmbro (AR: ombro a partir da cabeça)", () => {
  // escala do AR: 1 unidade = 0,2 m; olhando para −z
  const OLHO: [number, number, number] = [0, 1, 2.75];
  const FRENTE: [number, number, number] = [0, 0, -1];

  it("mão levantada à frente do rosto (onde a câmera a vê): o laser vai para a frente, sem subir", () => {
    const mao: [number, number, number] = [0.5, 1 - 0.4, 2.75 - 1.5]; // 10 cm à direita, 8 cm abaixo, 30 cm à frente
    const r = raioDoOmbro(OLHO, FRENTE, mao, 0.2);
    expect(r.dir[2]).toBeLessThan(-0.9);
    expect(r.dir[1]).toBeLessThan(0.1); // não sobe
  });

  it("mão à direita: o laser converge para o centro", () => {
    const r = raioDoOmbro(OLHO, FRENTE, [0.5, 0.6, 1.25], 0.2);
    expect(r.dir[0]).toBeLessThan(0.05);
  });

  it("olhando para outro lado, o laser segue o olhar", () => {
    const r = raioDoOmbro(OLHO, [1, 0, 0], [2, 1 - 0.4, 2.75 + 0.5], 0.2);
    expect(r.dir[0]).toBeGreaterThan(0.9);
  });
});

describe("suavizarRaio", () => {
  it("anda parte do caminho e mantém a direção unitária", () => {
    const a = { origem: [0, 0, 0] as [number, number, number], dir: [0, 0, -1] as [number, number, number] };
    const b = { origem: [1, 0, 0] as [number, number, number], dir: [1, 0, 0] as [number, number, number] };
    const r = suavizarRaio(a, b, 0.5);
    expect(r.origem[0]).toBeCloseTo(0.5);
    expect(Math.hypot(...r.dir)).toBeCloseTo(1);
    expect(suavizarRaio(undefined, b)).toBe(b);
  });
});

describe("miraInteligente (magnetismo)", () => {
  const alvos: Alvo[] = [
    { id: "perto-do-raio", pos: [0.6, 0, -3], raio: 0.2 },
    { id: "longe-do-raio", pos: [2.5, 0, -3], raio: 0.2 },
  ];

  it("sem acerto direto, gruda no objeto mais próximo da direção do raio", () => {
    const r = miraInteligente({ origem: [0, 0, 0], dir: [0, 0, -1] }, alvos);
    expect(r?.id).toBe("perto-do-raio");
    expect(r?.direto).toBe(false);
  });

  it("acerto direto tem prioridade", () => {
    const r = miraInteligente({ origem: [0, 0, 0], dir: [0.2, 0, -1].map((v) => v / Math.hypot(0.2, 1)) as [number, number, number] }, alvos);
    expect(r?.id).toBe("perto-do-raio");
    expect(r?.direto).toBe(true);
  });

  it("fora do cone (ou atrás da mão) não gruda", () => {
    expect(miraInteligente({ origem: [0, 0, 0], dir: [0, 1, 0] }, alvos)).toBeNull();
    expect(miraInteligente({ origem: [0, 0, 0], dir: [0, 0, 1] }, alvos)).toBeNull();
  });
});
