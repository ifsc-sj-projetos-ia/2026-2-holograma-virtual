import { GESTOS, type Gesto, type PontoMao } from "./tipos";

/**
 * Coleta própria de gestos: grava SÓ os 21 pontos da mão (nenhuma imagem) e exporta um
 * CSV no mesmo esquema lido por `src/holograma/coleta.py`.
 */
export type Dominio = "pc" | "cardboard";

export interface AmostraColeta {
  pessoaId: string;
  dominio: Dominio;
  gravacao: number; // nº da gravação (uma por clique), para análises por sessão
  gesto: Gesto;
  mao: string;      // "Left" | "Right" segundo o MediaPipe
  largura: number;
  altura: number;
  tMs: number;      // instante dentro da gravação
  pontos: PontoMao[];
}

const N = 21;
export const COLUNAS_COLETA = [
  "fonte", "dominio", "pessoa_id", "gravacao", "amostra_id", "gesto", "mao", "largura", "altura", "t_ms",
  ...Array.from({ length: N }, (_, i) => [`x${i}`, `y${i}`]).flat(),
  ...Array.from({ length: N }, (_, i) => `z${i}`),
];

/** ID anônimo: letras minúsculas/números, 2 a 12 caracteres (ex.: p01). Nunca o nome. */
export function pessoaIdValido(id: string): boolean {
  return /^[a-z0-9]{2,12}$/.test(id);
}

/**
 * Nome do CSV: inclui data e hora, para cada sessão de gravação virar um arquivo próprio
 * (o treino usa o arquivo como "sessão" quando há uma pessoa só — ver src/holograma/coleta.py).
 */
export function nomeArquivo(pessoaId: string, dominio: Dominio, quando: Date = new Date()): string {
  const d = (n: number) => String(n).padStart(2, "0");
  const carimbo = `${quando.getFullYear()}${d(quando.getMonth() + 1)}${d(quando.getDate())}-${d(quando.getHours())}${d(quando.getMinutes())}`;
  return `propria_${pessoaId}_${dominio}_${carimbo}.csv`;
}

const num = (v: number) => (Number.isFinite(v) ? Number(v.toFixed(5)).toString() : "");

export function paraCsv(amostras: AmostraColeta[]): string {
  const linhas = [COLUNAS_COLETA.join(",")];
  amostras.forEach((a, i) => {
    if (a.pontos.length !== N) return;
    linhas.push([
      "propria", a.dominio, a.pessoaId, a.gravacao, `${a.pessoaId}-${a.dominio}-${a.gravacao}-${i}`, a.gesto, a.mao,
      a.largura, a.altura, Math.round(a.tMs),
      ...a.pontos.flatMap((p) => [num(p.x), num(p.y)]),
      ...a.pontos.map((p) => num(p.z ?? 0)),
    ].join(","));
  });
  return linhas.join("\n") + "\n";
}

export function contarPorGesto(amostras: AmostraColeta[]): Record<Gesto, number> {
  const c = Object.fromEntries(GESTOS.map((g) => [g, 0])) as Record<Gesto, number>;
  for (const a of amostras) c[a.gesto]++;
  return c;
}

/** Remove a última gravação inteira (botão "desfazer"). */
export function desfazerUltima(amostras: AmostraColeta[]): AmostraColeta[] {
  if (!amostras.length) return amostras;
  const ultima = amostras[amostras.length - 1].gravacao;
  return amostras.filter((a) => a.gravacao !== ultima);
}
