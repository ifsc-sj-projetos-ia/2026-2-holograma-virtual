import { describe, expect, it } from "vitest";
import { colidirEsferas, empurrarPorMao, VELOCIDADE_MIN_EMPURRAO, type Esfera } from "../colisoes";
import { Interacao } from "../interacao";
import type { V3 } from "../tipos";

const esfera = (pos: V3, vel: V3 = [0, 0, 0], raio = 0.2): Esfera => ({ pos, vel, raio });

describe("colisão entre esferas", () => {
  it("separa esferas sobrepostas e não mexe nas distantes", () => {
    const a = esfera([0, 0, 0]);
    const b = esfera([0.3, 0, 0]);
    expect(colidirEsferas(a, b)).toBe(true);
    expect(b.pos[0] - a.pos[0]).toBeCloseTo(0.4);
    expect(colidirEsferas(esfera([0, 0, 0]), esfera([1, 0, 0]))).toBe(false);
  });

  it("choque frontal: velocidades trocam (amortecidas)", () => {
    const a = esfera([0, 0, 0], [2, 0, 0]);
    const b = esfera([0.39, 0, 0], [0, 0, 0]);
    colidirEsferas(a, b, false, 1);
    expect(a.vel[0]).toBeCloseTo(0);
    expect(b.vel[0]).toBeCloseTo(2);
  });

  it("esfera fixa (segurada) só empurra a outra", () => {
    const a = esfera([0, 0, 0]);
    const b = esfera([0.3, 0, 0]);
    colidirEsferas(a, b, true);
    expect(a.pos).toEqual([0, 0, 0]);
    expect(b.pos[0]).toBeCloseTo(0.4);
  });
});

describe("empurrão pela mão", () => {
  it("mão lenta atravessa (para poder pegar); mão rápida empurra", () => {
    const obj = esfera([0.1, 0, 0]);
    expect(empurrarPorMao(obj, [0, 0, 0], [VELOCIDADE_MIN_EMPURRAO / 2, 0, 0], 0.06)).toBe(false);
    expect(obj.pos[0]).toBe(0.1);
    expect(empurrarPorMao(obj, [0, 0, 0], [3, 0, 0], 0.06)).toBe(true);
    expect(obj.pos[0]).toBeCloseTo(0.26);
    expect(obj.vel[0]).toBeGreaterThan(3);
  });
});

describe("integração com a interação", () => {
  it("um tapa da mão empurra o objeto; objetos colidem entre si", () => {
    const it_ = new Interacao();
    const esf = it_.objeto("esfera")!;
    const p = [...esf.pos] as V3;
    const dt = 1 / 30;
    // mão aberta passando rápido da esquerda para a direita pelo centro da esfera
    for (let i = 0; i < 8; i++) {
      const x = p[0] - 0.5 + i * 0.12;
      it_.atualizar(i * dt, dt, [{ id: "R", pos: [x, p[1], p[2]], angulo: 0, gesto: "ABERTA", contatos: [[x, p[1], p[2]]] }]);
    }
    expect(esf.vel[0]).toBeGreaterThan(0.5);

    const it2 = new Interacao();
    const a = it2.objeto("cubo")!;
    const b = it2.objeto("esfera")!;
    a.pos = [0, 0, 0];
    b.pos = [0.2, 0, 0];
    it2.simular(dt);
    expect(Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1], b.pos[2] - a.pos[2])).toBeGreaterThanOrEqual(0.69);
  });
});

describe("piscina de bolinhas", () => {
  it("as bolinhas assentam no chão, dentro da piscina, sem se sobrepor muito", async () => {
    const { CENARIOS, LIMITES_PISCINA } = await import("../catalogo");
    const it_ = new Interacao();
    it_.trocarCenario(CENARIOS.piscina.objetos, CENARIOS.piscina.limites);
    for (let i = 0; i < 240; i++) it_.simular(1 / 60);
    const bolas = it_.objetos.filter((o) => o.id.startsWith("bolinha"));
    expect(bolas.length).toBe(90);
    for (const b of bolas) {
      expect(b.pos[0]).toBeGreaterThanOrEqual(LIMITES_PISCINA.xMin);
      expect(b.pos[0]).toBeLessThanOrEqual(LIMITES_PISCINA.xMax);
      expect(b.pos[1]).toBeGreaterThanOrEqual(LIMITES_PISCINA.chao);
    }
    let pior = 0;
    for (let i = 0; i < bolas.length; i++)
      for (let j = i + 1; j < bolas.length; j++) {
        const d = Math.hypot(...([0, 1, 2].map((k) => bolas[i].pos[k] - bolas[j].pos[k])) as [number, number, number]);
        pior = Math.max(pior, 0.26 - d);
      }
    expect(pior).toBeLessThan(0.03); // sobreposição máxima de 3 cm
    const lentas = bolas.filter((b) => Math.hypot(...b.vel) < 0.3).length;
    expect(lentas / bolas.length).toBeGreaterThan(0.9); // quase todas paradas
  });
});
