import { LIMITES_PADRAO } from "./fisica";
import type { V3 } from "./tipos";

/**
 * Onde a cena do jogo fica no mundo real (modo AR).
 *
 * Escala: a física e o alcance foram calibrados no modo PC, onde a mão (pulso → base do dedo
 * médio) mede ≈ 0,11 × 3,4 ≈ 0,37 unidades; uma mão real mede ≈ 9 cm (≈ 0,24 m por unidade).
 * Usamos um pouco menos (0,20): com 0,24 a cena tinha 1,25 m de largura e, no Cardboard (cada
 * olho vê só a faixa central da câmera), os objetos das pontas ficavam fora da vista.
 * A mão fica ~20% maior em unidades da cena: alcança e empurra com um pouco mais de folga.
 */
export const METROS_POR_UNIDADE = 0.2;
/** O centro da mesa virtual fica a esta distância (horizontal) à frente dos olhos. */
export const DISTANCIA_MESA = 0.55;
/** Altura inicial da mesa: esta distância abaixo dos olhos (ajustável com Mesa ↑/↓). */
export const MESA_ABAIXO_DOS_OLHOS = 0.45;
export const PASSO_ALTURA = 0.05;

export interface Palco {
  /** Origem da cena no mundo (m). O chão da cena (`LIMITES_PADRAO.chao`) cai na altura da mesa. */
  pos: V3;
  /** Giro em torno do eixo vertical: o +z da cena aponta para quem olha (como a câmera do PC). */
  yaw: number;
}

/**
 * Coloca a mesa à frente de quem olha: `olho` é a posição da cabeça e `frente` a direção do
 * olhar (o −z da câmera), ambos no mundo. Só a parte horizontal do olhar conta.
 */
export function posicionarPalco(olho: V3, frente: V3, ajusteAltura = 0): Palco {
  let fx = frente[0];
  let fz = frente[2];
  const n = Math.hypot(fx, fz);
  if (n < 1e-6) [fx, fz] = [0, -1]; // olhando reto para baixo/cima: usa o −z do mundo
  else [fx, fz] = [fx / n, fz / n];
  const mesaY = olho[1] - MESA_ABAIXO_DOS_OLHOS + ajusteAltura;
  return {
    pos: [olho[0] + fx * DISTANCIA_MESA, mesaY - LIMITES_PADRAO.chao * METROS_POR_UNIDADE, olho[2] + fz * DISTANCIA_MESA],
    // rotation.y = θ leva o +z local para (sen θ, 0, cos θ); queremos −frente (na direção de quem olha)
    yaw: Math.atan2(-fx, -fz),
  };
}
