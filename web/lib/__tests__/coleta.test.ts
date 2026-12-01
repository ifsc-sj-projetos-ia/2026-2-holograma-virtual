import { describe, expect, it } from "vitest";
import {
  COLUNAS_COLETA, contarPorGesto, desfazerUltima, nomeArquivo, paraCsv, pessoaIdValido, type AmostraColeta,
} from "../coleta";
import { ABERTA } from "./maos";

const amostra = (gravacao: number, gesto: AmostraColeta["gesto"] = "PUNHO"): AmostraColeta => ({
  pessoaId: "p01", dominio: "pc", gravacao, gesto, mao: "Right", largura: 640, altura: 480, tMs: 33.4,
  pontos: ABERTA().map((p) => ({ ...p, z: -0.01 })),
});

describe("coleta", () => {
  it("valida o ID anônimo", () => {
    expect(pessoaIdValido("p01")).toBe(true);
    expect(pessoaIdValido("Nicolas Arthur")).toBe(false);
    expect(pessoaIdValido("a")).toBe(false);
  });

  it("gera CSV com cabeçalho e uma linha por amostra, no esquema do Python", () => {
    const csv = paraCsv([amostra(1), amostra(1, "PINCA")]);
    const linhas = csv.trim().split("\n");
    expect(linhas[0].split(",")).toEqual(COLUNAS_COLETA);
    expect(linhas).toHaveLength(3);
    const campos = linhas[1].split(",");
    expect(campos).toHaveLength(COLUNAS_COLETA.length);
    expect(campos.slice(0, 10)).toEqual(["propria", "pc", "p01", "1", "p01-pc-1-0", "PUNHO", "Right", "640", "480", "33"]);
    expect(COLUNAS_COLETA).toContain("x20");
    expect(COLUNAS_COLETA).toContain("z20");
  });

  it("ignora amostra incompleta", () => {
    const ruim = { ...amostra(1), pontos: ABERTA().slice(0, 10) };
    expect(paraCsv([ruim]).trim().split("\n")).toHaveLength(1);
  });

  it("conta por gesto e desfaz a última gravação", () => {
    const lista = [amostra(1), amostra(1), amostra(2, "ABERTA")];
    expect(contarPorGesto(lista).PUNHO).toBe(2);
    expect(desfazerUltima(lista)).toHaveLength(2);
    expect(desfazerUltima([])).toEqual([]);
  });

  it("nome do arquivo", () => {
    expect(nomeArquivo("p03", "cardboard", new Date(2026, 11, 1, 18, 5))).toBe("propria_p03_cardboard_20261201-1805.csv");
  });
});

describe("contrato com o Python", () => {
  it("grava um CSV de exemplo (sintético) lido pelos testes do Python", async () => {
    const { writeFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const lista = (["ABERTA", "PUNHO", "PINCA", "APONTAR", "OUTRO"] as const).flatMap((g, k) =>
      [1, 2].map((rep) => ({ ...amostra(k * 2 + rep, g), pessoaId: rep === 1 ? "s01" : "s02" })),
    );
    const csv = paraCsv(lista);
    writeFileSync(join(__dirname, "coleta_exemplo_sintetico.csv"), csv);
    expect(csv.split("\n")[0]).toBe(COLUNAS_COLETA.join(","));
  });
});
