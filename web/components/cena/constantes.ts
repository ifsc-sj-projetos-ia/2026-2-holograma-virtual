import type { Gesto } from "@/lib/tipos";

/** Cor de cada gesto: usada na mão 3D, no anel do chão e no painel. */
export const CORES_GESTO: Record<Gesto, string> = {
  ABERTA: "#7dd3fc",
  PUNHO: "#f97316",
  PINCA: "#facc15",
  APONTAR: "#a78bfa",
  OUTRO: "#94a3b8",
};

/** Contorno da luva por gesto: branco, com um leve tom ao segurar ou apontar (estilo Quest). */
export const CORES_LUVA: Record<Gesto, string> = {
  ABERTA: "#e8eef5",
  PUNHO: "#ffe2c4",
  PINCA: "#fff3c4",
  APONTAR: "#ece6ff",
  OUTRO: "#e8eef5",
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
