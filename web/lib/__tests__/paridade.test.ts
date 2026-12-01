import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { preverMLP, validarModelo, type ModeloMLP } from "../mlp";
import { features2d } from "../normalizacao";

/**
 * Paridade Python × TypeScript: `python -m holograma.treino` grava exemplos reais
 * (paridade.json) com as features e as probabilidades calculadas pelo scikit-learn.
 * O app precisa chegar exatamente aos mesmos números.
 */
const FIXTURE = join(__dirname, "paridade.json");
const MODELO = join(__dirname, "..", "..", "public", "modelo_gestos.json");
const disponivel = existsSync(FIXTURE) && existsSync(MODELO);

describe.skipIf(!disponivel)("paridade com o Python", () => {
  const fixture = disponivel ? JSON.parse(readFileSync(FIXTURE, "utf8")) : { casos: [] };
  const modelo: ModeloMLP = disponivel ? JSON.parse(readFileSync(MODELO, "utf8")) : (null as never);

  it("o modelo exportado é válido", () => {
    expect(() => validarModelo(modelo)).not.toThrow();
  });

  it("features iguais às do Python", () => {
    for (const c of fixture.casos) {
      const pts = c.pontos.map(([x, y]: number[]) => ({ x, y }));
      const f = features2d(pts, c.largura, c.altura)!;
      c.features.forEach((v: number, i: number) => expect(f[i]).toBeCloseTo(v, 4));
    }
  });

  it("probabilidades iguais às do scikit-learn", () => {
    for (const c of fixture.casos) {
      const p = preverMLP(modelo, c.features);
      // pesos foram arredondados para 7 casas no JSON
      c.probabilidades.forEach((v: number, i: number) => expect(p[i]).toBeCloseTo(v, 3));
    }
  });
});
