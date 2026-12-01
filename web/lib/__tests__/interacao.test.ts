import { describe, expect, it } from "vitest";
import { passoFisica, LIMITES_PADRAO } from "../fisica";
import { CARENCIA_SUMIU, difAngulo, ESCALA_MAX, Interacao, TEMPO_REINICIO, type MaoEntrada } from "../interacao";
import type { Gesto, V3 } from "../tipos";

const DT = 1 / 30;

/** Roda `n` quadros com as mãos dadas por função do índice do quadro. */
function rodar(it: Interacao, t0: number, n: number, maos: (i: number) => MaoEntrada[]): number {
  let t = t0;
  for (let i = 0; i < n; i++) {
    t += DT;
    it.atualizar(t, DT, maos(i));
  }
  return t;
}

const mao = (id: string, pos: V3, gesto: Gesto, angulo = 0, giro?: number): MaoEntrada => ({ id, pos, gesto, angulo, giro });

describe("segurar, mover, girar e soltar", () => {
  it("pega ao fechar a mão perto do objeto e o objeto segue a mão", () => {
    const it_ = new Interacao();
    const esfera = it_.objeto("esfera")!;
    const p0 = [...esfera.pos] as V3;
    let t = rodar(it_, 0, 3, () => [mao("R", p0, "ABERTA")]);
    t = rodar(it_, t, 1, () => [mao("R", p0, "PUNHO")]);
    expect(it_.segurando("R")).toBe("esfera");
    rodar(it_, t, 10, (i) => [mao("R", [p0[0] + 0.05 * (i + 1), p0[1], p0[2]], "PUNHO")]);
    expect(esfera.pos[0]).toBeCloseTo(p0[0] + 0.5, 5);
    expect(esfera.vel).toEqual([0, 0, 0]);
  });

  it("segurado, o objeto vai para a frente das pontas dos dedos (sem salto)", () => {
    const it_ = new Interacao();
    const esf = it_.objeto("esfera")!;
    const p = [...esf.pos] as V3;
    const dir: V3 = [0, 1, 0]; // dedos apontando para cima
    const m = (g: Gesto): MaoEntrada => ({ id: "R", pos: p, angulo: 0, gesto: g, direcao: dir });
    let t = rodar(it_, 0, 2, () => [m("ABERTA")]);
    t = rodar(it_, t, 1, () => [m("PINCA")]);
    const r = esf.raio * 0.85;
    const y1 = esf.pos[1];
    expect(y1).toBeLessThan(p[1] + r); // primeiro quadro: ainda deslizando
    rodar(it_, t, 10, () => [m("PINCA")]);
    expect(esf.pos[1]).toBeCloseTo(p[1] + r, 2);
    expect(esf.pos[0]).toBeCloseTo(p[0], 5);
  });

  it("não pega arrastando a mão já fechada por cima do objeto", () => {
    const it_ = new Interacao();
    const cubo = it_.objeto("cubo")!;
    const longe: V3 = [cubo.pos[0] + 2, cubo.pos[1], 0];
    const t = rodar(it_, 0, 3, () => [mao("R", longe, "PUNHO")]);
    rodar(it_, t, 3, () => [mao("R", cubo.pos, "PUNHO")]);
    expect(it_.segurando("R")).toBeNull();
  });

  it("gira no eixo vertical ao girar o antebraço (giro)", () => {
    const it_ = new Interacao();
    const cubo = it_.objeto("cubo")!;
    const p = [...cubo.pos] as V3;
    let t = rodar(it_, 0, 2, () => [mao("R", p, "ABERTA", 0, 0)]);
    t = rodar(it_, t, 1, () => [mao("R", p, "PUNHO", 0, 0)]);
    rodar(it_, t, 6, (i) => [mao("R", p, "PUNHO", 0, 0.2 * (i + 1))]);
    expect(cubo.rotY).toBeCloseTo(1.2);
    expect(cubo.rot).toBeCloseTo(0);
  });

  it("o giro acumulado não salta ao passar de 180°", () => {
    expect(difAngulo(-3.1, 3.1)).toBeCloseTo(2 * Math.PI - 6.2);
    const it_ = new Interacao();
    const toro = it_.objeto("toro")!;
    const p = [...toro.pos] as V3;
    let t = rodar(it_, 0, 2, () => [mao("R", p, "ABERTA", 3.0)]);
    t = rodar(it_, t, 1, () => [mao("R", p, "PINCA", 3.0)]);
    rodar(it_, t, 1, () => [mao("R", p, "PINCA", -3.0)]); // +0,28 rad, não −6
    expect(toro.rot).toBeCloseTo(2 * Math.PI - 6, 5);
  });

  it("gira junto com o pulso", () => {
    const it_ = new Interacao();
    const toro = it_.objeto("toro")!;
    const p = [...toro.pos] as V3;
    let t = rodar(it_, 0, 2, () => [mao("R", p, "ABERTA", 0)]);
    t = rodar(it_, t, 1, () => [mao("R", p, "PINCA", 0)]);
    rodar(it_, t, 5, () => [mao("R", p, "PINCA", 0.8)]);
    expect(toro.rot).toBeCloseTo(0.8);
  });

  it("arremessa com a velocidade da mão ao abrir", () => {
    const it_ = new Interacao();
    const esfera = it_.objeto("esfera")!;
    const p0 = [...esfera.pos] as V3;
    let t = rodar(it_, 0, 2, () => [mao("R", p0, "ABERTA")]);
    t = rodar(it_, t, 1, () => [mao("R", p0, "PUNHO")]);
    // mão indo para a direita a 3 unidades/s
    t = rodar(it_, t, 6, (i) => [mao("R", [p0[0] + 0.1 * (i + 1), p0[1], 0], "PUNHO")]);
    rodar(it_, t, 1, () => [mao("R", [p0[0] + 0.7, p0[1], 0], "ABERTA")]);
    expect(it_.segurando("R")).toBeNull();
    expect(esfera.vel[0]).toBeGreaterThan(2);
  });

  it("solta quando a mão some por mais que a carência", () => {
    const it_ = new Interacao();
    const p = [...it_.objeto("cubo")!.pos] as V3;
    let t = rodar(it_, 0, 2, () => [mao("R", p, "ABERTA")]);
    t = rodar(it_, t, 2, () => [mao("R", p, "PUNHO")]);
    t = rodar(it_, t, 3, () => []); // ~0,1 s: ainda segura
    expect(it_.objeto("cubo")!.seguradoPor).toBe("R");
    rodar(it_, t, Math.ceil(CARENCIA_SUMIU * 30) + 1, () => []);
    expect(it_.objeto("cubo")!.seguradoPor).toBeNull();
  });

  it("histerese: leituras OUTRO/APONTAR no meio do giro não soltam; só ABERTA solta", () => {
    const it_ = new Interacao();
    const p = [...it_.objeto("esfera")!.pos] as V3;
    let t = rodar(it_, 0, 2, () => [mao("R", p, "ABERTA")]);
    t = rodar(it_, t, 1, () => [mao("R", p, "PINCA")]);
    t = rodar(it_, t, 4, (i) => [mao("R", p, i % 2 ? "OUTRO" : "APONTAR")]);
    expect(it_.segurando("R")).toBe("esfera");
    rodar(it_, t, 1, () => [mao("R", p, "ABERTA")]);
    expect(it_.segurando("R")).toBeNull();
  });
});

describe("escala com duas pinças", () => {
  it("afastar as mãos aumenta, respeitando o limite", () => {
    const it_ = new Interacao();
    const esfera = it_.objeto("esfera")!;
    const [x, y] = esfera.pos;
    let t = rodar(it_, 0, 2, () => [mao("L", [x - 0.2, y, 0], "ABERTA"), mao("R", [x + 0.2, y, 0], "ABERTA")]);
    t = rodar(it_, t, 1, () => [mao("L", [x - 0.2, y, 0], "PINCA"), mao("R", [x + 0.2, y, 0], "PINCA")]);
    expect(it_.escalando?.objeto).toBe("esfera");
    t = rodar(it_, t, 1, () => [mao("L", [x - 0.4, y, 0], "PINCA"), mao("R", [x + 0.4, y, 0], "PINCA")]);
    expect(esfera.escala).toBeCloseTo(2);
    t = rodar(it_, t, 1, () => [mao("L", [x - 2, y, 0], "PINCA"), mao("R", [x + 2, y, 0], "PINCA")]);
    expect(esfera.escala).toBe(ESCALA_MAX);
    // soltando as duas, o tamanho fica
    rodar(it_, t, 1, () => [mao("L", [x - 2, y, 0], "ABERTA"), mao("R", [x + 2, y, 0], "ABERTA")]);
    expect(it_.escalando).toBeNull();
    expect(esfera.escala).toBe(ESCALA_MAX);
  });

  it("começa quando uma mão já segura e a outra pinça perto", () => {
    const it_ = new Interacao();
    const cubo = it_.objeto("cubo")!;
    const p = [...cubo.pos] as V3;
    let t = rodar(it_, 0, 2, () => [mao("R", p, "ABERTA")]);
    t = rodar(it_, t, 1, () => [mao("R", p, "PINCA")]);
    expect(it_.segurando("R")).toBe("cubo");
    rodar(it_, t, 1, () => [mao("R", p, "PINCA"), mao("L", [p[0] - 0.3, p[1], 0], "PINCA")]);
    expect(it_.escalando?.objeto).toBe("cubo");
  });
});

describe("detecção e física desacopladas", () => {
  it("sem simular a física, objeto solto não se move na leitura das mãos", () => {
    const it_ = new Interacao();
    const y0 = it_.objeto("esfera")!.pos[1];
    it_.atualizar(0.1, 0, [], false);
    expect(it_.objeto("esfera")!.pos[1]).toBe(y0);
    it_.simular(0.1);
    expect(it_.objeto("esfera")!.pos[1]).toBeLessThan(y0);
  });

  it("segura e arremessa com leituras espaçadas (detecção a ~15 Hz)", () => {
    const it_ = new Interacao();
    const esfera = it_.objeto("esfera")!;
    const p0 = [...esfera.pos] as V3;
    const passo = 1 / 15;
    let t = 0;
    for (const g of ["ABERTA", "ABERTA", "PUNHO"] as const) it_.atualizar((t += passo), 0, [mao("R", p0, g)], false);
    expect(it_.segurando("R")).toBe("esfera");
    for (let i = 1; i <= 3; i++) it_.atualizar((t += passo), 0, [mao("R", [p0[0] + 0.2 * i, p0[1], 0], "PUNHO")], false);
    it_.atualizar((t += passo), 0, [mao("R", [p0[0] + 0.8, p0[1], 0], "ABERTA")], false);
    expect(esfera.vel[0]).toBeGreaterThan(2);
  });
});

describe("catálogo de objetos", () => {
  it("aceita outro catálogo e reinicia para ele (sem compartilhar posições)", () => {
    const defs = [{ id: "moeda", forma: "cilindro" as const, cor: "#fff", pos: [0, 0, 0] as V3, raio: 0.3, modelo: "/m.glb" }];
    const it_ = new Interacao(undefined, defs);
    expect(it_.objetos.map((o) => o.id)).toEqual(["moeda"]);
    it_.objetos[0].pos[0] = 5;
    it_.reiniciar();
    expect(it_.objetos[0].pos[0]).toBe(0);
    expect(defs[0].pos[0]).toBe(0);
    expect(it_.objetos[0].modelo).toBe("/m.glb");
  });
});

describe("reiniciar e física", () => {
  it("as duas mãos apontando para o vazio por 3 s reiniciam a cena; uma só, não", () => {
    const it_ = new Interacao();
    it_.objeto("cubo")!.pos = [9, 9, 9];
    const n = Math.ceil(TEMPO_REINICIO / DT) + 2;
    const t = rodar(it_, 0, n, () => [mao("R", [0, 0, 0], "APONTAR")]);
    expect(it_.objeto("cubo")!.pos[0]).toBe(9);
    rodar(it_, t, n, () => [mao("R", [0, 0, 0], "APONTAR"), mao("L", [0.5, 0, 0], "APONTAR")]);
    expect(it_.objeto("cubo")!.pos[0]).toBeLessThan(0);
  });

  it("objeto solto cai, quica e para no chão", () => {
    const c = { pos: [0, 1, 0] as V3, vel: [0, 0, 0] as V3, rot: 0, velAng: 0, raio: 0.3, escala: 1 };
    let quicou = false;
    for (let i = 0; i < 600; i++) {
      passoFisica(c, DT);
      if (c.vel[1] > 0) quicou = true;
    }
    expect(quicou).toBe(true);
    expect(c.pos[1]).toBeCloseTo(LIMITES_PADRAO.chao + 0.3, 2);
    expect(Math.abs(c.vel[1])).toBeLessThan(0.5);
  });

  it("não atravessa as paredes", () => {
    const c = { pos: [0, 0, 0] as V3, vel: [50, 0, 0] as V3, rot: 0, velAng: 0, raio: 0.3, escala: 1 };
    for (let i = 0; i < 60; i++) passoFisica(c, DT);
    expect(c.pos[0]).toBeLessThanOrEqual(LIMITES_PADRAO.xMax);
  });
});
