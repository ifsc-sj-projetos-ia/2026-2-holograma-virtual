import { LIMITES_PADRAO, type Limites } from "./fisica";
import type { DefinicaoObjeto } from "./interacao";

/**
 * Cenários e objetos (dados puros). Modelos e texturas de terceiros: ver web/CREDITOS.md.
 * O tamanho de cada modelo é medido ao carregar e ajustado ao `raio` (diâmetro = 2 × raio).
 * Os textos de `info` aparecem no cartão 3D e são lidos em voz alta: sem emoji (a fonte 3D
 * é local e não tem emoji) e curtos.
 */

export type Publico = "criancas" | "engenharia" | "livre";
export type IdCenario = "objetos" | "piscina" | "espaco" | "pomar" | "fazenda" | "oficina";

export interface Cenario {
  id: IdCenario;
  nome: string;
  emoji: string;
  publico: Publico;
  descricao: string;
  objetos: DefinicaoObjeto[];
  limites: Limites;
  /** 1 = gravidade normal; 0 = os objetos flutuam (espaço, bancada de inspeção). */
  gravidade: number;
  /** Fala as informações em voz alta por padrão (cenários para crianças). */
  voz: boolean;
  /** Cor de fundo no modo PC (no Cardboard o fundo é a câmera). */
  fundo?: string;
}

export const CATALOGO: DefinicaoObjeto[] = [
  {
    id: "moeda", forma: "cilindro", cor: "#facc15", pos: [-1.3, 0.6, 0], raio: 0.35, modelo: "/modelos/moeda/moeda.glb",
    info: { titulo: "Moeda", texto: "Segure com o punho ou com a pinça e gire o pulso para virar a moeda." },
  },
  {
    id: "trofeu", forma: "cone", cor: "#fbbf24", pos: [0, 0.9, 0], raio: 0.38, modelo: "/modelos/trofeu/trofeu.glb",
    info: { titulo: "Troféu", texto: "Use as duas mãos em pinça e afaste para deixar o troféu maior." },
  },
  {
    id: "caminhao", forma: "cubo", cor: "#ef4444", pos: [1.3, 0.6, 0], raio: 0.42, modelo: "/modelos/caminhao/caminhao.glb", escalaModelo: 1.1,
    info: { titulo: "Caminhão", texto: "Segure, leve para cima e abra a mão em movimento para arremessar." },
  },
];

/** Paredes da piscina de bolinhas (as bolinhas quicam nelas). */
export const LIMITES_PISCINA: Limites = { ...LIMITES_PADRAO, xMin: -1.9, xMax: 1.9, zMin: -1.3, zMax: 0.9 };

const CORES_BOLINHAS = ["#ef4444", "#facc15", "#22c55e", "#3b82f6", "#f97316", "#a855f7"];

/** Bolinhas em grade, soltas de alturas um pouco diferentes (sorteio fixo: a cena é sempre igual). */
export function bolinhas(n = 90, raio = 0.13): DefinicaoObjeto[] {
  let semente = 7;
  const aleatorio = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  const passo = raio * 2.1;
  const lim = LIMITES_PISCINA;
  const colunas = Math.floor((lim.xMax - lim.xMin - 2 * raio) / passo) + 1;
  const linhas = Math.floor((lim.zMax - lim.zMin - 2 * raio) / passo) + 1;
  return Array.from({ length: n }, (_, k) => {
    const camada = Math.floor(k / (colunas * linhas));
    const resto = k % (colunas * linhas);
    const x = lim.xMin + raio + (resto % colunas) * passo + (aleatorio() - 0.5) * 0.02;
    const z = lim.zMin + raio + Math.floor(resto / colunas) * passo + (aleatorio() - 0.5) * 0.02;
    const y = lim.chao + raio + camada * passo + aleatorio() * 0.4;
    return { id: `bolinha-${k}`, forma: "esfera" as const, cor: CORES_BOLINHAS[k % CORES_BOLINHAS.length], pos: [x, y, z], raio };
  });
}

// ---------------------------------------------------------------- Sistema Solar

const TEX = "/texturas/planetas";

/** Tamanhos fora de escala (o Sol teria 109 Terras de diâmetro): legíveis lado a lado. */
export const SISTEMA_SOLAR: DefinicaoObjeto[] = [
  {
    id: "sol", forma: "esfera", cor: "#fbbf24", pos: [-2.0, 0.9, -0.4], raio: 0.55, textura: `${TEX}/sun.jpg`, brilhaSozinho: true,
    info: { titulo: "Sol", texto: "O Sol é uma estrela. Caberiam mais de um milhão de Terras dentro dele. Aqui os tamanhos não estão em escala!" },
  },
  {
    id: "mercurio", forma: "esfera", cor: "#9ca3af", pos: [-1.15, 1.25, 0], raio: 0.14, textura: `${TEX}/mercury.jpg`,
    info: { titulo: "Mercúrio", texto: "É o planeta mais perto do Sol e o menor de todos. Um ano lá dura só 88 dias." },
  },
  {
    id: "venus", forma: "esfera", cor: "#fcd34d", pos: [-0.7, 0.75, 0.1], raio: 0.2, textura: `${TEX}/venus_atmosphere.jpg`,
    info: { titulo: "Vênus", texto: "É o planeta mais quente, mais até que Mercúrio, porque as nuvens grossas prendem o calor." },
  },
  {
    id: "terra", forma: "esfera", cor: "#3b82f6", pos: [-0.15, 1.25, 0], raio: 0.22, textura: `${TEX}/earth_daymap.jpg`,
    info: { titulo: "Terra", texto: "Nosso planeta! É o único onde sabemos que existe vida. Cerca de 70 por cento dele é coberto de água." },
  },
  {
    id: "lua", forma: "esfera", cor: "#d1d5db", pos: [0.25, 1.55, 0.1], raio: 0.09, textura: `${TEX}/moon.jpg`,
    info: { titulo: "Lua", texto: "A Lua gira em volta da Terra. Ela não tem luz própria: brilha porque reflete a luz do Sol." },
  },
  {
    id: "marte", forma: "esfera", cor: "#dc2626", pos: [0.45, 0.7, 0.1], raio: 0.17, textura: `${TEX}/mars.jpg`,
    info: { titulo: "Marte", texto: "O planeta vermelho: a cor vem da ferrugem do solo. Lá fica o maior vulcão do Sistema Solar." },
  },
  {
    id: "jupiter", forma: "esfera", cor: "#d97706", pos: [1.15, 1.2, -0.3], raio: 0.4, textura: `${TEX}/jupiter.jpg`,
    info: { titulo: "Júpiter", texto: "O maior planeta. Caberiam mais de mil Terras dentro dele, e a sua mancha vermelha é uma tempestade maior que a Terra." },
  },
  {
    id: "saturno", forma: "esfera", cor: "#fde68a", pos: [1.25, 0.2, 0.2], raio: 0.3, textura: `${TEX}/saturn.jpg`, anel: `${TEX}/saturn_ring_alpha.png`,
    info: { titulo: "Saturno", texto: "Famoso pelos anéis, feitos de pedaços de gelo e rocha. É tão leve para o tamanho que flutuaria numa banheira gigante." },
  },
  {
    id: "urano", forma: "esfera", cor: "#67e8f9", pos: [2.05, 0.95, -0.2], raio: 0.24, textura: `${TEX}/uranus.jpg`,
    info: { titulo: "Urano", texto: "Urano gira deitado de lado! Por isso cada polo passa 42 anos de dia e 42 anos de noite." },
  },
  {
    id: "netuno", forma: "esfera", cor: "#3b82f6", pos: [2.1, 0.2, 0.3], raio: 0.23, textura: `${TEX}/neptune.jpg`,
    info: { titulo: "Netuno", texto: "O planeta mais distante do Sol. Tem os ventos mais fortes do Sistema Solar, com mais de 2 mil quilômetros por hora." },
  },
];

// ---------------------------------------------------------------- Pomar

const fruta = (id: string, arquivo: string, titulo: string, texto: string, pos: [number, number, number], cor: string, raio = 0.26): DefinicaoObjeto => ({
  id, forma: "esfera", cor, pos, raio, modelo: `/modelos/pomar/${arquivo}.glb`, info: { titulo, texto },
});

export const POMAR: DefinicaoObjeto[] = [
  fruta("maca", "apple", "Maçã", "A maçã boia na água porque cerca de um quarto dela é ar.", [-1.8, 0.4, 0], "#ef4444"),
  fruta("banana", "banana", "Banana", "A bananeira não é uma árvore: é uma erva gigante! A banana tem potássio, bom para os músculos.", [-1.15, 0.4, 0.1], "#facc15", 0.36),
  fruta("pera", "pear", "Pera", "A pera é colhida ainda verde e amadurece depois, fora do pé.", [-0.5, 0.4, 0], "#a3e635"),
  fruta("laranja", "orange", "Laranja", "A laranja tem muita vitamina C, que ajuda o corpo a se proteger de doenças.", [0.15, 0.4, 0.1], "#fb923c"),
  fruta("melancia", "watermelon", "Melancia", "A melancia tem mais de 90 por cento de água. Ótima para matar a sede no calor!", [0.95, 0.5, -0.2], "#16a34a", 0.38),
  fruta("uva", "grapes", "Uva", "A uva cresce em cachos numa planta chamada videira. A uva seca vira uva-passa!", [1.75, 0.4, 0], "#7c3aed"),
  fruta("morango", "strawberry", "Morango", "As sementes do morango ficam do lado de fora: são cerca de 200 em cada um!", [-1.4, 1.3, -0.3], "#e11d48", 0.22),
  fruta("limao", "lemon", "Limão", "O limão é azedo por causa do ácido cítrico, e também tem bastante vitamina C.", [0, 1.3, -0.3], "#fde047", 0.22),
  fruta("abacaxi", "pineapple", "Abacaxi", "O abacaxi leva quase dois anos para crescer, no meio de uma planta baixinha.", [1.4, 1.3, -0.3], "#eab308", 0.32),
];

// ---------------------------------------------------------------- Fazenda

const animal = (id: string, arquivo: string, titulo: string, texto: string, pos: [number, number, number], cor: string, raio = 0.32): DefinicaoObjeto => ({
  id, forma: "cubo", cor, pos, raio, modelo: `/modelos/fazenda/animal-${arquivo}.glb`, animacao: "idle", info: { titulo, texto },
});

export const FAZENDA: DefinicaoObjeto[] = [
  animal("vaca", "cow", "Vaca", "A vaca tem o estômago dividido em quatro partes e passa horas ruminando: mastigando de novo o capim.", [-1.8, 0.3, -0.3], "#f5f5f4"),
  animal("porco", "pig", "Porco", "Porcos são muito inteligentes e quase não suam: rolam na lama para se refrescar.", [-0.9, 0.3, 0.2], "#f9a8d4"),
  animal("cachorro", "dog", "Cachorro", "O faro do cachorro é milhares de vezes melhor que o nosso. Cada focinho tem um desenho único.", [0, 0.3, -0.3], "#a16207"),
  animal("gato", "cat", "Gato", "Gatos dormem de 12 a 16 horas por dia. Ronronar costuma mostrar que estão tranquilos.", [0.9, 0.3, 0.2], "#f97316"),
  animal("leao", "lion", "Leão", "O leão vive em grupos e o rugido dele pode ser ouvido a 8 quilômetros de distância.", [1.8, 0.3, -0.3], "#d97706"),
  animal("elefante", "elephant", "Elefante", "O maior animal da terra firme. Usa a tromba para beber, cheirar, pegar coisas e até abraçar.", [-1.3, 1.3, -0.5], "#94a3b8", 0.38),
  animal("girafa", "giraffe", "Girafa", "O animal mais alto do mundo. E o pescoço dela tem só 7 ossos, igual ao nosso!", [0, 1.4, -0.6], "#fbbf24", 0.4),
  animal("pinguim", "penguin", "Pinguim", "O pinguim é uma ave que não voa, mas nada muito bem: usa as asas como nadadeiras.", [1.3, 1.3, -0.5], "#1f2937"),
];

// ---------------------------------------------------------------- Oficina (engenharia)

export const OFICINA: DefinicaoObjeto[] = [
  {
    id: "redutor", forma: "cubo", cor: "#64748b", pos: [0, 0.6, 0], raio: 0.7, montagem: "redutor", explodivel: true,
    info: {
      titulo: "Redutor de engrenagens",
      texto: "Diminui a velocidade do motor e aumenta a força de giro, o torque. Pince com as duas mãos e afaste para abrir.",
    },
  },
];

// ---------------------------------------------------------------- cenários

export const CENARIOS: Record<IdCenario, Cenario> = {
  espaco: {
    id: "espaco", nome: "Sistema Solar", emoji: "🪐", publico: "criancas", gravidade: 0, voz: true, fundo: "#02030a",
    descricao: "Planetas flutuando para pegar, girar e comparar.", objetos: SISTEMA_SOLAR, limites: LIMITES_PADRAO,
  },
  pomar: {
    id: "pomar", nome: "Pomar", emoji: "🍎", publico: "criancas", gravidade: 1, voz: true,
    descricao: "Frutas para pegar, arremessar e conhecer.", objetos: POMAR, limites: LIMITES_PADRAO,
  },
  fazenda: {
    id: "fazenda", nome: "Fazenda", emoji: "🐄", publico: "criancas", gravidade: 1, voz: true,
    descricao: "Animais para segurar, girar e aprender sobre eles.", objetos: FAZENDA, limites: LIMITES_PADRAO,
  },
  oficina: {
    id: "oficina", nome: "Oficina", emoji: "⚙️", publico: "engenharia", gravidade: 0, voz: false, fundo: "#0f172a",
    descricao: "Um redutor de engrenagens: abra com as duas mãos e aponte para cada peça.", objetos: OFICINA, limites: LIMITES_PADRAO,
  },
  objetos: {
    id: "objetos", nome: "Objetos 3D", emoji: "🏆", publico: "livre", gravidade: 1, voz: false,
    descricao: "Moeda, troféu e caminhão: os gestos básicos.", objetos: CATALOGO, limites: LIMITES_PADRAO,
  },
  piscina: {
    id: "piscina", nome: "Piscina de bolinhas", emoji: "🟡", publico: "livre", gravidade: 1, voz: false,
    descricao: "90 bolinhas para empurrar com a mão.", objetos: [...bolinhas(), CATALOGO[1]], limites: LIMITES_PISCINA,
  },
};

/** Cenários ainda em construção: não aparecem nos menus (ver o plano em docs/05_plano_execucao.md). */
const EM_CONSTRUCAO: ReadonlySet<IdCenario> = new Set(["oficina"]);

/** Ordem de exibição (crianças, engenharia, livre). */
export const LISTA_CENARIOS: Cenario[] = Object.values(CENARIOS).filter((c) => !EM_CONSTRUCAO.has(c.id));

export const NOMES_PUBLICO: Record<Publico, string> = {
  criancas: "Educação infantil",
  engenharia: "Engenharia",
  livre: "Livre",
};
