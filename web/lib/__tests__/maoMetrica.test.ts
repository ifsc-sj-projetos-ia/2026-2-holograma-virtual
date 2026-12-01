import { describe, expect, it } from "vitest";
import * as THREE from "three";

import { aplicarMatriz, distanciaMao, inversaRigida, pontosNoMundo } from "../maoMetrica";
import type { PontoMao } from "../tipos";
import { ABERTA } from "./maos";

/** Projeção de uma câmera de celular (fov vertical 50°, tela 16:9), column-major. */
const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 20);
const P = camera.projectionMatrix.elements;

/** Forma 3D de uma mão (metros, eixos do MediaPipe: y para baixo), a partir da mão sintética. */
function formaReal(escala = 0.18): PontoMao[] {
  const pts = ABERTA();
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return pts.map((p, i) => ({ x: (p.x - cx) * escala, y: (p.y - cy) * escala, z: (i % 5) * 0.004 }));
}

/** Coloca a forma a `d` m da câmera (centro em (cx, cy) no espaço da câmera) e projeta na imagem. */
function fotografar(forma: PontoMao[], d: number, cx = 0, cy = 0) {
  const mz = forma.reduce((s, p) => s + (p.z ?? 0), 0) / forma.length;
  const naCamera = forma.map((p) => new THREE.Vector3(cx + p.x, cy - p.y, -(d + ((p.z ?? 0) - mz))));
  const imagem = naCamera.map((v) => {
    const c = v.clone().applyMatrix4(camera.projectionMatrix);
    return { x: (c.x + 1) / 2, y: (1 - c.y) / 2 };
  });
  return { imagem, naCamera };
}

describe("distanciaMao", () => {
  it("recupera a distância da mão a partir do desenho e da forma real", () => {
    for (const d of [0.25, 0.45, 0.7]) {
      const forma = formaReal();
      const { imagem } = fotografar(forma, d, 0.05, -0.03);
      expect(distanciaMao(imagem, forma, P)).toBeCloseTo(d, 2);
    }
  });

  it("devolve null quando não dá para estimar", () => {
    const forma = formaReal();
    const parada = forma.map(() => ({ x: 0.5, y: 0.5 }));
    expect(distanciaMao(parada, forma, P)).toBeNull();
    expect(distanciaMao([], [], P)).toBeNull();
  });
});

describe("pontosNoMundo", () => {
  it("põe cada ponto sobre o raio do seu pixel, na posição real (câmera parada)", () => {
    const forma = formaReal();
    const { imagem, naCamera } = fotografar(forma, 0.4, -0.06, 0.02);
    const identidade = new THREE.Matrix4().elements;
    const mundo = pontosNoMundo(imagem, forma, { projecao: P, pose: identidade })!;
    mundo.forEach((p, i) => {
      expect(p[0]).toBeCloseTo(naCamera[i].x, 2);
      expect(p[1]).toBeCloseTo(naCamera[i].y, 2);
      expect(p[2]).toBeCloseTo(naCamera[i].z, 2);
    });
  });

  it("aplica a pose da câmera (celular girado e deslocado no mundo)", () => {
    const forma = formaReal();
    const { imagem, naCamera } = fotografar(forma, 0.5);
    const pose = new THREE.Matrix4().compose(
      new THREE.Vector3(1, 1.4, -2),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, 0.8, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    const mundo = pontosNoMundo(imagem, forma, { projecao: P, pose: pose.elements })!;
    const esperado = naCamera[0].clone().applyMatrix4(pose);
    expect(mundo[0][0]).toBeCloseTo(esperado.x, 2);
    expect(mundo[0][1]).toBeCloseTo(esperado.y, 2);
    expect(mundo[0][2]).toBeCloseTo(esperado.z, 2);
  });
});

describe("inversaRigida", () => {
  it("desfaz uma transformação com rotação, translação e escala uniforme", () => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(0.3, 1.1, -0.6),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 1.2, 0)),
      new THREE.Vector3(0.24, 0.24, 0.24),
    );
    const inv = inversaRigida(m.elements);
    const p = aplicarMatriz(m.elements, 1, 2, 3);
    const volta = aplicarMatriz(inv, ...p);
    expect(volta[0]).toBeCloseTo(1, 6);
    expect(volta[1]).toBeCloseTo(2, 6);
    expect(volta[2]).toBeCloseTo(3, 6);
  });
});
