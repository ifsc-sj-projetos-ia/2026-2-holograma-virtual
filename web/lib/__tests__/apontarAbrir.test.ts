import { describe, expect, it } from "vitest";
import * as THREE from "three";

import { raioDoOlhar } from "../apontar";
import { OFICINA } from "../catalogo";
import { LIMITES_PADRAO } from "../fisica";
import { Interacao, PRIMITIVOS, TEMPO_REINICIO, type MaoEntrada } from "../interacao";
import { girarEuler, MONTAGENS, posicaoPeca } from "../montagens";
import type { Gesto, V3 } from "../tipos";

const DT = 1 / 30;
const OLHO: V3 = [0, 0.7, 5.2];

function rodar(it: Interacao, t0: number, n: number, maos: () => MaoEntrada[]): number {
  let t = t0;
  for (let i = 0; i < n; i++) {
    t += DT;
    it.atualizar(t, DT, maos());
  }
  return t;
}

/** Mão apontando: a ponta do dedo fica entre o olho e o alvo (raio do olhar passa por ele). */
function apontandoPara(alvo: V3, gesto: Gesto = "APONTAR"): MaoEntrada {
  const ponta: V3 = [OLHO[0] + (alvo[0] - OLHO[0]) * 0.6, OLHO[1] + (alvo[1] - OLHO[1]) * 0.6, OLHO[2] + (alvo[2] - OLHO[2]) * 0.6];
  return { id: "R", pos: ponta, gesto, angulo: 0, raio: raioDoOlhar(OLHO, ponta) };
}

const comInfo = PRIMITIVOS.map((d) => ({ ...d, info: { titulo: d.id.toUpperCase(), texto: `sobre ${d.id}` } }));

describe("apontar para aprender", () => {
  it("apontar para um objeto por 0,4 s mostra a informação dele", () => {
    const it_ = new Interacao(LIMITES_PADRAO, comInfo, 0);
    const cubo = it_.objeto("cubo")!;
    rodar(it_, 0, 5, () => [apontandoPara(cubo.pos)]);
    expect(it_.info).toBeNull(); // 0,17 s: ainda não
    rodar(it_, 0.2, 10, () => [apontandoPara(cubo.pos)]);
    expect(it_.info?.titulo).toBe("CUBO");
    expect(it_.apontado.get("R")?.id).toBe("cubo");
  });

  it("só passar a MIRA (mão aberta) num objeto por 1 s mostra a informação, sem gesto especial", () => {
    const it_ = new Interacao(LIMITES_PADRAO, comInfo, 0);
    const cubo = it_.objeto("cubo")!;
    rodar(it_, 0, 15, () => [apontandoPara(cubo.pos, "ABERTA")]); // 0,5 s
    expect(it_.info).toBeNull();
    expect(it_.apontado.get("R")?.id).toBe("cubo"); // anel de progresso aparecendo
    rodar(it_, 0.5, 18, () => [apontandoPara(cubo.pos, "ABERTA")]); // > 1 s no total
    expect(it_.info?.titulo).toBe("CUBO");
  });

  it("apontando (☝️) quase certo, o magnetismo puxa para o objeto", () => {
    const it_ = new Interacao(LIMITES_PADRAO, comInfo, 0);
    const c = it_.objeto("cubo")!;
    rodar(it_, 0, 20, () => [apontandoPara([c.pos[0] - 0.45, c.pos[1] + 0.2, c.pos[2]], "APONTAR")]);
    expect(it_.info?.titulo).toBe("CUBO");
  });

  it("com a mão aberta não há magnetismo: mira quase certa não pega o objeto", () => {
    const it_ = new Interacao(LIMITES_PADRAO, comInfo, 0);
    const c = it_.objeto("cubo")!;
    rodar(it_, 0, 40, () => [apontandoPara([c.pos[0] - 0.45, c.pos[1] + 0.2, c.pos[2]], "ABERTA")]);
    expect(it_.info).toBeNull();
    expect(it_.miraDe("R")).toBeNull();
  });

  it("apontar (para um objeto ou para o vazio) com uma mão nunca reinicia a cena", () => {
    const it_ = new Interacao(LIMITES_PADRAO, comInfo, 0);
    const cubo = it_.objeto("cubo")!;
    rodar(it_, 0, Math.ceil(TEMPO_REINICIO / DT) + 5, () => [apontandoPara(cubo.pos)]);
    expect(it_.progressoReinicio).toBe(0);
    cubo.pos = [-1, 1, -1];
    rodar(it_, 10, Math.ceil(TEMPO_REINICIO / DT) + 5, () => [apontandoPara([0, 6, -10])]);
    expect(it_.objeto("cubo")!.pos).toEqual([-1, 1, -1]);
  });
});

describe("abrir o conjunto com as duas mãos (vista explodida)", () => {
  const novo = () => new Interacao(LIMITES_PADRAO, OFICINA, 0);

  it("duas pinças afastando abrem e aproximando remontam; não mudam o tamanho", () => {
    const it_ = novo();
    const r = it_.objeto("redutor")!;
    const [x, y, z] = r.pos;
    let t = rodar(it_, 0, 1, () => [{ id: "L", pos: [x - 0.3, y, z], gesto: "PINCA", angulo: 0 }, { id: "R", pos: [x + 0.3, y, z], gesto: "PINCA", angulo: 0 }]);
    expect(it_.escalando?.modo).toBe("abrir");
    t = rodar(it_, t, 1, () => [{ id: "L", pos: [x - 0.6, y, z], gesto: "PINCA", angulo: 0 }, { id: "R", pos: [x + 0.6, y, z], gesto: "PINCA", angulo: 0 }]);
    expect(r.explosao).toBeCloseTo(1);
    expect(r.escala).toBe(1);
    t = rodar(it_, t, 1, () => [{ id: "L", pos: [x - 0.45, y, z], gesto: "PINCA", angulo: 0 }, { id: "R", pos: [x + 0.45, y, z], gesto: "PINCA", angulo: 0 }]);
    expect(r.explosao).toBeCloseTo(0.5);
    // soltar: fica aberto como estava, no mesmo lugar
    rodar(it_, t, 2, () => []);
    expect(it_.escalando).toBeNull();
    expect(r.explosao).toBeCloseTo(0.5);
    expect(r.seguradoPor).toBeNull();
  });

  it("duas mãos abertas perto do conjunto também abrem", () => {
    const it_ = novo();
    const r = it_.objeto("redutor")!;
    const [x, y, z] = r.pos;
    let t = rodar(it_, 0, 1, () => [{ id: "L", pos: [x - 0.25, y, z], gesto: "ABERTA", angulo: 0 }, { id: "R", pos: [x + 0.25, y, z], gesto: "ABERTA", angulo: 0 }]);
    t = rodar(it_, t, 1, () => [{ id: "L", pos: [x - 0.5, y, z], gesto: "ABERTA", angulo: 0 }, { id: "R", pos: [x + 0.5, y, z], gesto: "ABERTA", angulo: 0 }]);
    expect(r.explosao).toBeCloseTo(1);
    void t;
  });

  it("mãos abertas longe do conjunto não abrem nada", () => {
    const it_ = novo();
    const r = it_.objeto("redutor")!;
    rodar(it_, 0, 3, () => [{ id: "L", pos: [-2.4, 2, 1], gesto: "ABERTA", angulo: 0 }, { id: "R", pos: [2.4, 2, 1], gesto: "ABERTA", angulo: 0 }]);
    expect(it_.escalando).toBeNull();
    expect(r.explosao).toBe(0);
  });

  it("com o conjunto aberto, apontar mostra a função de cada peça", () => {
    const it_ = novo();
    const r = it_.objeto("redutor")!;
    r.explosao = 1;
    const coroa = MONTAGENS.redutor.pecas.find((p) => p.id === "coroa")!;
    const pos = posicaoPeca(r, coroa);
    rodar(it_, 0, 20, () => [apontandoPara(pos)]);
    expect(it_.info?.id).toBe("redutor/coroa");
    expect(it_.info?.titulo).toBe("Coroa");
  });
});

describe("posição das peças", () => {
  it("girarEuler gira igual ao three.js (Euler XYZ)", () => {
    const v = new THREE.Vector3(0.3, -0.2, 0.5).applyEuler(new THREE.Euler(0.4, -1.1, 0.7));
    const [x, y, z] = girarEuler([0.3, -0.2, 0.5], 0.4, -1.1, 0.7);
    expect(x).toBeCloseTo(v.x);
    expect(y).toBeCloseTo(v.y);
    expect(z).toBeCloseTo(v.z);
  });

  it("pinhão e coroa estão engrenados (distância entre centros = soma dos raios)", () => {
    const [pinhao, coroa] = ["pinhao", "coroa"].map((id) => MONTAGENS.redutor.pecas.find((p) => p.id === id)!);
    expect(coroa.pos[0] - pinhao.pos[0]).toBeCloseTo(pinhao.medidas[0] + coroa.medidas[0]);
  });
});

describe("laser da mão (pegar de longe, como no Quest)", () => {
  it("objeto na mira acende e pinçar o puxa até a mão", () => {
    const it_ = new Interacao(LIMITES_PADRAO, PRIMITIVOS, 0);
    const toro = it_.objeto("toro")!; // em (1,3; 0,6; 0): longe da mão
    const mao = (gesto: Gesto): MaoEntrada => {
      const e = apontandoPara(toro.pos, gesto);
      return { ...e, pos: [0, 2, 3], direcao: [0, 0, -1] }; // a mão fica longe do toro
    };
    let t = rodar(it_, 0, 3, () => [mao("ABERTA")]);
    expect(it_.miraDe("R")).toBe("toro");
    expect(it_.miras.get("R")?.id).toBe("toro");
    t = rodar(it_, t, 1, () => [mao("PINCA")]);
    expect(it_.segurando("R")).toBe("toro");
    const d0 = Math.hypot(toro.pos[0], toro.pos[1] - 2, toro.pos[2] - 3);
    rodar(it_, t, 10, () => [mao("PINCA")]);
    const d1 = Math.hypot(toro.pos[0], toro.pos[1] - 2, toro.pos[2] - 3);
    expect(d1).toBeLessThan(d0 * 0.2); // veio até a mão
    expect(it_.miras.has("R")).toBe(false); // segurando: sem laser
  });

  it("sem nada na mira, o laser vai até o alcance máximo e fechar a mão não pega nada", () => {
    const it_ = new Interacao(LIMITES_PADRAO, PRIMITIVOS, 0);
    const longe = (g: Gesto): MaoEntrada => ({ ...apontandoPara([0, 9, -9], g), pos: [0, 2, 3] });
    const t = rodar(it_, 0, 3, () => [longe("ABERTA")]);
    expect(it_.miras.get("R")?.id).toBeNull();
    rodar(it_, t, 2, () => [longe("PUNHO")]);
    expect(it_.segurando("R")).toBeNull();
  });
});
