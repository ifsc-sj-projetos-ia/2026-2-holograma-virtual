import { describe, expect, it } from "vitest";
import { giroMao, MAPEAMENTO_PC, profundidade, pontoParaMundo } from "../mapeamento";
import { FiltroUmEuro, SuavizadorV3 } from "../suavizacao";
import { maoSintetica } from "./maos";

const ASPECTO = 640 / 480;
const aberta = (tamanho: number) => maoSintetica({ esticados: [true, true, true, true], tamanho });

describe("profundidade", () => {
  it("modo espelho (padrão): mão mais perto da câmera (maior) vem para perto de você (z maior)", () => {
    expect(MAPEAMENTO_PC.profundidade).toBe("espelho");
    const longe = profundidade(aberta(0.08), ASPECTO, MAPEAMENTO_PC);
    const perto = profundidade(aberta(0.16), ASPECTO, MAPEAMENTO_PC);
    expect(perto).toBeGreaterThan(longe);
  });

  it("modo empurrar faz o contrário", () => {
    const cfg = { ...MAPEAMENTO_PC, profundidade: "empurrar" as const };
    expect(profundidade(aberta(0.16), ASPECTO, cfg)).toBeLessThan(profundidade(aberta(0.08), ASPECTO, cfg));
  });

  it("respeita os limites", () => {
    const z = profundidade(aberta(0.9), ASPECTO, MAPEAMENTO_PC);
    expect(z).toBe(MAPEAMENTO_PC.zMax);
  });

  it("espelha x na webcam frontal", () => {
    const [xEsq] = pontoParaMundo({ x: 0.2, y: 0.5 }, 0, MAPEAMENTO_PC);
    expect(xEsq).toBeGreaterThan(0); // lado esquerdo da imagem = direita na cena
  });
});

describe("suavização (One Euro)", () => {
  it("reduz o tremor de uma mão parada", () => {
    const f = new FiltroUmEuro();
    const saidas: number[] = [];
    for (let i = 0; i < 60; i++) saidas.push(f.filtrar(1 + (i % 2 ? 0.05 : -0.05), i / 30));
    const ultimas = saidas.slice(-10);
    expect(Math.max(...ultimas) - Math.min(...ultimas)).toBeLessThan(0.05);
  });

  it("acompanha um movimento rápido sem atraso grande", () => {
    const s = new SuavizadorV3();
    let p: number[] = [];
    for (let i = 0; i <= 15; i++) p = s.filtrar([i * 0.2, 0, 0], i / 30); // 6 unidades/s
    expect(p[0]).toBeGreaterThan(3 * 0.8);
  });
});

describe("giro do antebraço", () => {
  it("nós dos dedos alinhados com a câmera = 0; mínimo mais longe = giro positivo", () => {
    const p = aberta(0.1).map((q) => ({ ...q, z: 0 }));
    expect(giroMao(p, 1, false)).toBeCloseTo(Math.atan2(0, p[17].x - p[5].x));
    const girada = p.map((q, i) => (i === 17 ? { ...q, z: 0.05 } : q));
    expect(giroMao(girada, 1, false)).toBeGreaterThan(giroMao(p, 1, false));
  });
});
