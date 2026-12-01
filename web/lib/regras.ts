import { distancia } from "./normalizacao";
import {
  ANELAR_PONTA, INDICADOR_PONTA, MEDIO_PONTA, MINIMO_PONTA, POLEGAR_PONTA, PULSO, type Gesto,
} from "./tipos";

/**
 * Baseline por regras (sem aprendizado), usando os limiares observados na HaGRID
 * (docs/02_dados.md): dedo esticado ≈ 1,9–2,0 e dedo dobrado ≈ 0,7–1,0, medidos como
 * distância pulso → ponta dividida pelo tamanho da mão; pinça ≈ 0,16–0,19.
 */
export const LIMIAR_PINCA = 0.35;
export const LIMIAR_ESTICADO = 1.5;

export function classificarPorRegra(f: Float64Array): { gesto: Gesto; confianca: number } {
  const pinca = distancia(f, POLEGAR_PONTA, INDICADOR_PONTA);
  const esticados = [INDICADOR_PONTA, MEDIO_PONTA, ANELAR_PONTA, MINIMO_PONTA].map(
    (p) => distancia(f, PULSO, p) > LIMIAR_ESTICADO,
  );
  const n = esticados.filter(Boolean).length;
  let gesto: Gesto = "OUTRO";
  if (pinca < LIMIAR_PINCA) gesto = "PINCA";
  else if (n === 0) gesto = "PUNHO";
  else if (n === 4) gesto = "ABERTA";
  else if (n === 1 && esticados[0]) gesto = "APONTAR";
  return { gesto, confianca: 1 };
}
