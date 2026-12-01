import * as THREE from "three";

import type { V3 } from "./tipos";

/**
 * Giroscópio (DeviceOrientation) → orientação da câmera virtual (3 graus de liberdade).
 * Mesma convenção do antigo `DeviceOrientationControls` do three.js:
 * celular em pé, tela para você, apontando para o norte (alpha 0, beta 90, gamma 0)
 * = câmera olhando para -Z (identidade).
 */
const Z = new THREE.Vector3(0, 0, 1);
const EULER = new THREE.Euler();
const Q_TELA = new THREE.Quaternion();
const Q_MENOS_90_X = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -90° em X

export interface LeituraOrientacao {
  alpha: number; // graus
  beta: number;
  gamma: number;
}

/**
 * @param anguloTela  orientação da tela em graus (0 retrato, 90 paisagem) — screen.orientation.angle
 * @param alphaZero   alpha no momento do "recentralizar" (a direção atual vira a frente da cena)
 */
export function quaternionDispositivo(
  { alpha, beta, gamma }: LeituraOrientacao,
  anguloTela: number,
  alphaZero = 0,
  saida = new THREE.Quaternion(),
): THREE.Quaternion {
  const g = THREE.MathUtils.degToRad;
  EULER.set(g(beta), g(alpha - alphaZero), -g(gamma), "YXZ");
  saida.setFromEuler(EULER);
  saida.multiply(Q_MENOS_90_X);
  saida.multiply(Q_TELA.setFromAxisAngle(Z, -g(anguloTela)));
  return saida;
}

/**
 * Câmera → mundo: gira um ponto definido na frente da câmera (como no modo PC, com a câmera
 * em `centro` olhando para -Z) para a direção atual da cabeça. Usado para a mão acompanhar
 * o olhar enquanto os objetos ficam fixos no mundo.
 */
export function girarEmTorno(q: THREE.Quaternion, centro: V3): (v: V3) => V3 {
  const aux = new THREE.Vector3();
  return (v) => {
    aux.set(v[0] - centro[0], v[1] - centro[1], v[2] - centro[2]).applyQuaternion(q);
    return [aux.x + centro[0], aux.y + centro[1], aux.z + centro[2]];
  };
}
