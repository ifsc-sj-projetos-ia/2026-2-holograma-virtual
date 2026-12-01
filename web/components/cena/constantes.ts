import type { Gesto } from "@/lib/tipos";

/** Cor de cada gesto: usada na mão 3D, no anel do chão e no painel. */
export const CORES_GESTO: Record<Gesto, string> = {
  ABERTA: "#7dd3fc",
  PUNHO: "#f97316",
  PINCA: "#facc15",
  APONTAR: "#a78bfa",
  OUTRO: "#94a3b8",
};

/** Tom da luva por gesto: discreto (a luva é quase branca e só ganha cor ao segurar/apontar). */
export const CORES_LUVA: Record<Gesto, string> = {
  ABERTA: "#a5e3ff",
  PUNHO: "#ffc38a",
  PINCA: "#ffe58a",
  APONTAR: "#c9b8ff",
  OUTRO: "#d6dee8",
};

export const NOMES_GESTO: Record<Gesto, string> = {
  ABERTA: "✋ aberta",
  PUNHO: "✊ punho",
  PINCA: "🤏 pinça",
  APONTAR: "☝️ apontar",
  OUTRO: "outro",
};

/** Ligações entre os 21 pontos da mão (esqueleto do MediaPipe). */
export const LIGACOES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
