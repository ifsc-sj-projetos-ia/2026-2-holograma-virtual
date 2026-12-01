import { describe, expect, it } from "vitest";
import * as THREE from "three";

import { LIMITES_PADRAO } from "../fisica";
import { DISTANCIA_MESA, MESA_ABAIXO_DOS_OLHOS, METROS_POR_UNIDADE, posicionarPalco } from "../palcoAR";

describe("posicionarPalco", () => {
  it("põe a mesa à frente do olhar, abaixo dos olhos, com o chão da cena na altura da mesa", () => {
    const p = posicionarPalco([1, 1.5, 2], [0, -0.4, -1]);
    expect(p.pos[0]).toBeCloseTo(1);
    expect(p.pos[2]).toBeCloseTo(2 - DISTANCIA_MESA);
    const chaoDaCena = p.pos[1] + LIMITES_PADRAO.chao * METROS_POR_UNIDADE;
    expect(chaoDaCena).toBeCloseTo(1.5 - MESA_ABAIXO_DOS_OLHOS);
  });

  it("o +z da cena aponta para quem olha (em qualquer direção)", () => {
    for (const ang of [0, 0.7, 2, -2.5]) {
      const frente = new THREE.Vector3(Math.sin(ang), 0, -Math.cos(ang));
      const p = posicionarPalco([0, 1.6, 0], frente.toArray() as [number, number, number]);
      const zLocal = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(0, p.yaw, 0));
      expect(zLocal.dot(frente)).toBeCloseTo(-1);
    }
  });

  it("ajuste de altura sobe a mesa; olhar vertical não quebra", () => {
    const a = posicionarPalco([0, 1.6, 0], [0, 0, -1]);
    const b = posicionarPalco([0, 1.6, 0], [0, 0, -1], 0.1);
    expect(b.pos[1] - a.pos[1]).toBeCloseTo(0.1);
    const c = posicionarPalco([0, 1.6, 0], [0, -1, 0]);
    expect(Number.isFinite(c.yaw)).toBe(true);
  });
});
