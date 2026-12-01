import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { girarEmTorno, quaternionDispositivo } from "../orientacao";

const frente = (q: THREE.Quaternion) => new THREE.Vector3(0, 0, -1).applyQuaternion(q);

describe("orientação do celular → câmera", () => {
  it("celular em pé olhando o horizonte = câmera olhando para frente (-Z)", () => {
    const f = frente(quaternionDispositivo({ alpha: 0, beta: 90, gamma: 0 }, 0));
    expect(f.x).toBeCloseTo(0);
    expect(f.y).toBeCloseTo(0);
    expect(f.z).toBeCloseTo(-1);
  });

  it("virar para a esquerda (alpha +90) olha para -X", () => {
    const f = frente(quaternionDispositivo({ alpha: 90, beta: 90, gamma: 0 }, 0));
    expect(f.x).toBeCloseTo(-1);
    expect(f.z).toBeCloseTo(0);
  });

  it("inclinar para cima (beta > 90) olha para cima", () => {
    expect(frente(quaternionDispositivo({ alpha: 0, beta: 120, gamma: 0 }, 0)).y).toBeGreaterThan(0.4);
  });

  it("recentralizar: a direção atual vira a frente", () => {
    const f = frente(quaternionDispositivo({ alpha: 90, beta: 90, gamma: 0 }, 0, 90));
    expect(f.z).toBeCloseTo(-1);
  });

  it("girarEmTorno mantém o centro e gira o resto", () => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    const f = girarEmTorno(q, [0, 0, 5]);
    expect(f([0, 0, 5])).toEqual([0, 0, 5]);
    const p = f([0, 0, 4]); // 1 unidade à frente da câmera
    expect(p[0]).toBeCloseTo(-1);
    expect(p[2]).toBeCloseTo(5);
  });
});
