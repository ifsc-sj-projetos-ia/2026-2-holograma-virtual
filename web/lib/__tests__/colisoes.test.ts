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

describe("varredura da mão (sem tunelamento)", () => {
  it("mão rápida que pula por cima de uma fileira de bolinhas acerta todas", async () => {
    const { empurrarVarredura } = await import("../colisoes");
    // 6 bolinhas em linha; a mão pula de x=-1 para x=+1 em uma única leitura (~40 unidades/s)
    const bolas = [-0.6, -0.35, -0.1, 0.15, 0.4, 0.65].map((x) => esfera([x, 0.05, 0], [0, 0, 0], 0.13));
    const acertos = bolas.map((b) => empurrarVarredura(b, [-1, 0, 0], [1, 0, 0], 0.05, 0.09));
    expect(acertos.every(Boolean)).toBe(true);
    for (const b of bolas) expect(Math.hypot(...b.vel)).toBeGreaterThan(1);
  });

  it("de raspão empurra de lado; no caminho, para a frente da mão", async () => {
    const { empurrarVarredura } = await import("../colisoes");
    const lado = esfera([0, 0.18, 0], [0, 0, 0], 0.13);
    empurrarVarredura(lado, [-1, 0, 0], [1, 0, 0], 0.1, 0.09);
    expect(lado.pos[1]).toBeGreaterThan(0.2);
    expect(lado.vel[1]).toBeGreaterThan(0);
    const frente = esfera([0, 0, 0], [0, 0, 0], 0.13);
    empurrarVarredura(frente, [-1, 0, 0], [1, 0, 0], 0.1, 0.09);
    expect(frente.pos[0]).toBeGreaterThan(1);
    expect(frente.vel[0]).toBeGreaterThan(10);
  });

  it("mão lenta não empurra (pode chegar devagar para pegar)", async () => {
    const { empurrarVarredura } = await import("../colisoes");
    const b = esfera([0, 0, 0], [0, 0, 0], 0.13);
    expect(empurrarVarredura(b, [-0.02, 0, 0], [0.02, 0, 0], 0.1, 0.09)).toBe(false);
    expect(b.pos).toEqual([0, 0, 0]);
  });
});

describe("varredura na interação", () => {
  it("fechar os dedos (palma parada) não empurra; varrer a mão rápido empurra todas as bolinhas do caminho", () => {
    const it_ = new Interacao();
    const alvo = it_.objeto("esfera")!;
    const p = [...alvo.pos] as V3;
    const dt = 1 / 20;
    // dedos se fechando rápido sobre o objeto, palma (último ponto) parada
    for (let i = 0; i < 4; i++) {
      const dedo: V3 = [p[0], p[1] + 0.4 - i * 0.15, p[2]];
      it_.atualizar(i * dt, dt, [{ id: "R", pos: p, angulo: 0, gesto: "ABERTA", contatos: [dedo, [p[0], p[1] - 0.6, p[2]]] }], false);
    }
    expect(alvo.vel).toEqual([0, 0, 0]);

    // fileira de 5 bolinhas; a mão (palma) cruza tudo em uma única leitura
    const defs = [-0.6, -0.3, 0, 0.3, 0.6].map((x, k) => ({ id: `b${k}`, forma: "esfera" as const, cor: "#fff", pos: [x, 0, 0] as V3, raio: 0.13 }));
    const it2 = new Interacao(undefined, defs);
    const mao = (x: number, t: number) =>
      it2.atualizar(t, dt, [{ id: "R", pos: [x, 0, 0], angulo: 0, gesto: "ABERTA", contatos: [[x, 0, 0]] }], false);
    mao(-1.2, 0);
    mao(1.2, dt); // pulo de 2,4 unidades em 50 ms
    for (const o of it2.objetos) expect(Math.hypot(...o.vel)).toBeGreaterThan(1);
  });
});
