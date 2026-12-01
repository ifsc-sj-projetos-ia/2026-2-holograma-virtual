import { miraInteligente, Permanencia, raioAtinge, TEMPO_MIRA_INFO, TEMPO_SELECAO, type Alvo, type Raio } from "./apontar";
import { colidirEsferas, empurrarVarredura, type Esfera } from "./colisoes";
import { LIMITES_PADRAO, passoFisica, type CorpoFisico, type Limites } from "./fisica";
import { ABERTURA_PARA_PECAS, MONTAGENS, posicaoPeca } from "./montagens";
import { GESTOS_DE_SEGURAR, type Gesto, type V3 } from "./tipos";

export type FormaObjeto = "cubo" | "esfera" | "cilindro" | "toro" | "cone";

/** Definição de um objeto da cena (dados puros; ver lib/catalogo.ts). */
export interface DefinicaoObjeto {
  id: string;
  forma: FormaObjeto;   // forma primitiva (usada se não houver modelo 3D, ou como reserva)
  cor: string;
  pos: V3;
  raio: number;         // raio de colisão/alcance
  modelo?: string;      // caminho de um modelo GLB (opcional)
  escalaModelo?: number;  // ajuste fino do tamanho do modelo (1 = diâmetro igual a 2 × raio)
  animacao?: string;    // animação do GLB tocada em laço (ex.: "idle")
  textura?: string;     // textura equirretangular para a forma primitiva (planetas)
  anel?: string;        // textura do anel (Saturno)
  brilhaSozinho?: boolean; // tem luz própria (o Sol)
  montagem?: string;    // conjunto com peças (lib/montagens.ts)
  explodivel?: boolean; // duas pinças abrem o conjunto (vista explodida) em vez de escalar
  /** Nome e curiosidade mostrados ao apontar (e lidos em voz alta). */
  info?: { titulo: string; texto: string };
}

export interface Objeto extends CorpoFisico, Omit<DefinicaoObjeto, "pos" | "raio"> {
  seguradoPor: string | null;
  /** Rotação em torno do eixo vertical (girar o antebraço, como uma maçaneta). `rot` é o giro no plano da imagem. */
  rotY: number;
  /** Abertura da vista explodida (0 = montado, 1 = aberto). Só muda em objetos `explodivel`. */
  explosao: number;
}

/** Informação mostrada ao apontar: de um objeto ou de uma peça (`objeto/peça`). */
export interface InfoApontada {
  id: string;
  objetoId: string;
  titulo: string;
  texto: string;
}

/** Formas primitivas: padrão da lógica e dos testes. */
export const PRIMITIVOS: DefinicaoObjeto[] = [
  { id: "cubo", forma: "cubo", cor: "#4fc3f7", pos: [-1.3, 0.6, 0], raio: 0.35 },
  { id: "esfera", forma: "esfera", cor: "#ff8a65", pos: [0, 0.9, 0], raio: 0.35 },
  { id: "toro", forma: "toro", cor: "#ba68c8", pos: [1.3, 0.6, 0], raio: 0.38 },
];

/** Uma mão neste quadro, já no espaço do mundo. */
export interface MaoEntrada {
  id: string;
  pos: V3;      // ponto de pegada no mundo
  angulo: number; // giro da mão no plano da imagem (rad)
  giro?: number;  // giro do antebraço, pela linha dos nós dos dedos em 3D (rad)
  gesto: Gesto;   // gesto já filtrado (estável)
  contatos?: V3[]; // pontos da mão que empurram objetos (pontas dos dedos e palma)
  /** Direção unitária pulso → pontas dos dedos (no mundo). O objeto segurado fica à frente dos dedos. */
  direcao?: V3;
  /** Raio do olho passando pela ponta do indicador (apontar para aprender). */
  raio?: Raio;
}

interface EstadoMao {
  historico: { t: number; pos: V3; angulo: number }[];
  segurando: string | null;
  offset: V3;
  anguloAnt: number;
  giroAnt: number | null;
  vistaEm: number;
  contatosAnt: V3[] | null; // pontos de contato na leitura anterior (para a varredura)
  apontarDesde: number | null;
  gestoAnterior: Gesto;
  /** Objeto na mira do laser da mão (leitura anterior): pinçar/fechar a mão o puxa de longe. */
  mira: string | null;
  /** Última vez que o laser atingiu a mira (ela "gruda" um pouco: fechar a mão desloca o raio). */
  miraEm: number;
}

/** Mira do laser de uma mão: o objeto atingido (ou null) e onde o laser termina. */
export interface Mira {
  id: string | null;
  fim: V3;
}

/** Comprimento do laser quando não atinge nada (unidades da cena). */
export const ALCANCE_LASER = 3.5;
/** A mira continua valendo por este tempo depois que o raio sai do objeto (s). */
export const MIRA_GRUDA = 0.3;

/** Mira do laser: com magnetismo (ao apontar) ou só o acerto direto do raio. */
function mira(raio: Raio, alvos: Alvo[], magnetismo: boolean): { id: string; t: number; direto: boolean } | null {
  if (magnetismo) return miraInteligente(raio, alvos);
  const hit = raioAtinge(raio, alvos, 1);
  return hit && { ...hit, direto: true };
}

/** Velocidade média da mão na janela recente do histórico (unidades/s). */
function velocidade(h: { t: number; pos: V3 }[]): V3 {
  if (h.length < 2) return [0, 0, 0];
  const a = h[0];
  const b = h[h.length - 1];
  const dt = Math.max(b.t - a.t, 1e-3);
  return [(b.pos[0] - a.pos[0]) / dt, (b.pos[1] - a.pos[1]) / dt, (b.pos[2] - a.pos[2]) / dt];
}

/** Diferença entre ângulos no intervalo (-π, π]: evita saltos quando o ângulo passa de ±180°. */
export function difAngulo(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

interface EstadoEscala {
  objeto: string;
  maos: [string, string];
  d0: number;
  escala0: number;
  /** "escala" (duas pinças num objeto comum) ou "abrir" (vista explodida de um conjunto). */
  modo: "escala" | "abrir";
  gesto: Gesto;
  explosao0: number;
}

export const ALCANCE_EXTRA = 0.35;     // folga para pegar além do raio do objeto
export const ESCALA_MIN = 0.3;
export const ESCALA_MAX = 3;
export const JANELA_VELOCIDADE = 0.12; // segundos usados para medir a velocidade do arremesso
export const FATOR_ARREMESSO = 1.2;
export const VEL_MAX = 12;
export const TEMPO_REINICIO = 3;       // segundos com as DUAS mãos apontando para o vazio para reiniciar
/** Quanto a abertura muda por variação relativa da distância entre as mãos (dobrar a distância abre 100%). */
export const GANHO_ABERTURA = 1;
/** Uma mão que some por menos que isso (detecção falhou ao girar) continua segurando. */
export const CARENCIA_SUMIU = 0.35;
export const RAIO_CONTATO_MAO = 0.09;
/** Quanto do raio do objeto fica à frente das pontas dos dedos (1 = a borda encosta nos dedos). */
export const AFASTAMENTO_PEGADA = 0.85;
/** Fração do caminho até a posição de pegada percorrida a cada leitura (desliza em ~150 ms). */
export const SUAVIZACAO_PEGADA = 0.5;
const ITERACOES_COLISAO = 2;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function objetosIniciais(defs: DefinicaoObjeto[] = PRIMITIVOS): Objeto[] {
  return defs.map((d) => ({
    ...d,
    pos: [...d.pos] as V3,
    vel: [0, 0, 0] as V3,
    rot: 0,
    rotY: 0,
    velAng: 0,
    escala: 1,
    explosao: 0,
    seguradoPor: null,
  }));
}

/**
 * Máquina de estados das interações:
 * - PUNHO/PINCA perto de um objeto → segura; o objeto segue a mão e gira com o pulso;
 * - deixar de segurar (qualquer outro gesto ou a mão sumir) → solta com a velocidade da mão;
 * - PINCA com as duas mãos no mesmo objeto → escala pela distância entre as mãos;
 * - APONTAR parado por 2 s → reinicia a cena.
 * Não depende de React nem de three.js, para poder ser testada.
 */
export class Interacao {
  objetos: Objeto[];
  private maos = new Map<string, EstadoMao>();
  escalando: EstadoEscala | null = null;
  /** Progresso (0..1) do gesto de reiniciar, para a interface. */
  progressoReinicio = 0;
  /** Informação selecionada apontando (o cartão 3D), ou null. */
  info: InfoApontada | null = null;
  /** O que cada mão está apontando agora e o progresso da seleção (0..1). */
  apontado = new Map<string, { id: string; progresso: number; tempo: number }>();
  private permanencia = new Permanencia();


  constructor(
    private limites: Limites = LIMITES_PADRAO,
    private defs: DefinicaoObjeto[] = PRIMITIVOS,
    private gravidade = 1,
  ) {
    this.objetos = objetosIniciais(defs);
  }

  /** Troca o conjunto de objetos, os limites do espaço e a gravidade (0 = flutuam). */
  trocarCenario(defs: DefinicaoObjeto[], limites: Limites, gravidade = 1): void {
    this.defs = defs;
    this.limites = limites;
    this.gravidade = gravidade;
    this.reiniciar();
  }

  reiniciar(): void {
    this.objetos = objetosIniciais(this.defs);
    for (const m of this.maos.values()) m.segurando = null;
    this.escalando = null;
    this.info = null;
    this.apontado.clear();
    this.permanencia.limpar();
  }

  /**
   * Processa uma leitura das mãos no instante `t` (segundos).
   * Com `simularFisica = false`, só atualiza as mãos e o que elas seguram; a física dos
   * objetos soltos fica a cargo de `simular(dt)`, chamado a cada quadro da renderização.
   * Assim a detecção (mais lenta) e a renderização (60 FPS) ficam independentes.
   */
  atualizar(t: number, dt: number, entradas: MaoEntrada[], simularFisica = true): void {
    const vistas = new Set(entradas.map((e) => e.id));

    // Mãos que sumiram há mais que a carência soltam o que seguravam.
    for (const [id, m] of this.maos) {
      if (!vistas.has(id) && t - m.vistaEm > CARENCIA_SUMIU) {
        this.soltar(m, t);
        this.maos.delete(id);
        this.miras.delete(id);
        this.apontado.delete(id);
      }
    }

    for (const e of entradas) {
      let m = this.maos.get(e.id);
      if (!m) {
        m = {
          historico: [], segurando: null, offset: [0, 0, 0], anguloAnt: e.angulo, giroAnt: e.giro ?? null,
          vistaEm: t, contatosAnt: null, apontarDesde: null, gestoAnterior: e.gesto, mira: null, miraEm: 0,
        };
        this.maos.set(e.id, m);
      }
      const dtLeitura = t - m.vistaEm;
      m.vistaEm = t;
      this.empurrar(m, e.contatos ?? [e.pos], dtLeitura);
      m.historico.push({ t, pos: [...e.pos] as V3, angulo: e.angulo });
      while (m.historico.length > 2 && t - m.historico[0].t > JANELA_VELOCIDADE) m.historico.shift();
    }

    this.atualizarEscala(entradas);

    let reinicio = 0;
    for (const e of entradas) {
      const m = this.maos.get(e.id)!;
      const segura = GESTOS_DE_SEGURAR.has(e.gesto);
      const emEscala = this.escalando?.maos.includes(e.id) ?? false;

      // Histerese: só solta com a mão claramente ABERTA. Ao girar a mão, o classificador
      // pode ler OUTRO/APONTAR por alguns quadros: isso não derruba o objeto.
      if (m.segurando && e.gesto === "ABERTA") {
        this.soltar(m, t);
      } else if (m.segurando && !emEscala) {
        const obj = this.objeto(m.segurando);
        if (obj) {
          if (e.direcao) {
            // O objeto vai para a frente das pontas dos dedos, deslizando (sem salto).
            const r = obj.raio * obj.escala * AFASTAMENTO_PEGADA;
            const alvo: V3 = [e.pos[0] + e.direcao[0] * r, e.pos[1] + e.direcao[1] * r, e.pos[2] + e.direcao[2] * r];
            for (let i = 0; i < 3; i++) obj.pos[i] += (alvo[i] - obj.pos[i]) * SUAVIZACAO_PEGADA;
          } else {
            obj.pos = add(e.pos, m.offset);
          }
          // Giro acumulado quadro a quadro (sem saltos em ±180°).
          obj.rot += difAngulo(e.angulo, m.anguloAnt);
          if (e.giro !== undefined && m.giroAnt !== null) obj.rotY += difAngulo(e.giro, m.giroAnt);
          obj.vel = [0, 0, 0];
          obj.velAng = 0;
        }
      } else if (!m.segurando && segura && !emEscala) {
        // Só pega no momento em que a mão fecha: arrastar a mão fechada por cima não pega.
        const acabouDeFechar = !GESTOS_DE_SEGURAR.has(m.gestoAnterior);
        // Perto da mão: pega direto. Senão, o que estava na mira do laser vem até a mão
        // (como o "pegar de longe" das mãos do Meta Quest).
        const naMira = m.mira ? this.objeto(m.mira) : undefined;
        const alvo = acabouDeFechar ? this.maisProximoLivre(e.pos) ?? (naMira && !naMira.seguradoPor ? naMira : null) : null;
        if (alvo) {
          alvo.seguradoPor = e.id;
          m.segurando = alvo.id;
          m.offset = sub(alvo.pos, e.pos);
          // aproxima o objeto da mão aos poucos: fica com metade do deslocamento inicial
          m.offset = [m.offset[0] * 0.5, m.offset[1] * 0.5, m.offset[2] * 0.5];
        }
      }
      m.anguloAnt = e.angulo;
      if (e.giro !== undefined) m.giroAnt = e.giro;

      // Laser da mão: com a mão livre, mira o objeto (livre) que o raio atinge.
      this.atualizarMira(e, m, t);

      // Informação: ☝️ apontando (0,4 s) ou só a MIRA da mão livre parada num objeto (1 s).
      // Com o conjunto aberto, os alvos são as peças. A mira é inteligente (magnetismo).
      const livre = !m.segurando && e.raio && (e.gesto === "APONTAR" || !GESTOS_DE_SEGURAR.has(e.gesto));
      const alvo = livre ? mira(e.raio!, this.alvosApontaveis(), e.gesto === "APONTAR") : null;
      if (alvo) {
        this.apontado.set(e.id, { id: alvo.id, progresso: 0, tempo: e.gesto === "APONTAR" ? TEMPO_SELECAO : TEMPO_MIRA_INFO });
        // O cursor do laser vai até o alvo (ex.: uma peça dentro do conjunto aberto).
        const { origem: o, dir: d } = e.raio!;
        const fim: V3 = alvo.direto
          ? [o[0] + d[0] * Math.max(0, alvo.t), o[1] + d[1] * Math.max(0, alvo.t), o[2] + d[2] * Math.max(0, alvo.t)]
          : this.posicaoAlvo(alvo.id)?.pos ?? o;
        this.miras.set(e.id, { id: m.mira, fim });
      } else {
        this.apontado.delete(e.id);
      }
      const apontandoVazio = e.gesto === "APONTAR" && !m.segurando && !alvo;
      m.apontarDesde = apontandoVazio ? (m.apontarDesde ?? t) : null;
      m.gestoAnterior = e.gesto;
    }

    // Reiniciar: as DUAS mãos apontando para o vazio por 3 s (gesto deliberado — com o laser
    // sempre visível, uma mão só apontando para o nada enquanto procura algo é comum).
    const vazias = [...this.maos.values()].filter((m) => m.apontarDesde !== null);
    if (vazias.length >= 2) {
      const desde = Math.max(...vazias.map((m) => m.apontarDesde!));
      reinicio = (t - desde) / TEMPO_REINICIO;
      if (reinicio >= 1) {
        this.reiniciar();
        for (const m of vazias) m.apontarDesde = null;
        reinicio = 0;
      }
    }
    this.progressoReinicio = Math.min(1, reinicio);
    this.atualizarInfo(t);
    if (simularFisica) this.simular(dt);
  }

  /** Avança só a física dos objetos soltos (quadros sem leitura nova das mãos). */
  simular(dt: number): void {
    for (const o of this.objetos) {
      if (!o.seguradoPor) passoFisica(o, dt, this.limites, this.gravidade);
    }
    this.resolverColisoes();
  }

  /**
   * A mão empurra objetos soltos com VARREDURA: cada ponto de contato (pontas, falanges,
   * nós dos dedos, palma) varre o segmento da leitura anterior até a atual, então uma mão
   * rápida não atravessa o que estava no caminho. Só age se o ponto estiver rápido.
   */
  private empurrar(m: EstadoMao, contatos: V3[], dt: number): void {
    const ant = m.contatosAnt;
    m.contatosAnt = contatos.map((p) => [...p] as V3);
    if (!ant || ant.length !== contatos.length || dt <= 0 || dt > 0.25) return;
    // Só o deslocamento da MÃO INTEIRA (o último ponto é o centro da palma) conta: os dedos
    // se fechando para pegar não podem "dar um tapa" no objeto que você quer agarrar.
    const u = contatos.length - 1;
    const mov: V3 = [contatos[u][0] - ant[u][0], contatos[u][1] - ant[u][1], contatos[u][2] - ant[u][2]];
    for (const o of this.objetos) {
      if (o.seguradoPor) continue;
      const corpo: Esfera = { pos: o.pos, vel: o.vel, raio: o.raio * o.escala };
      for (const b of contatos) {
        const a: V3 = [b[0] - mov[0], b[1] - mov[1], b[2] - mov[2]];
        empurrarVarredura(corpo, a, b, dt, RAIO_CONTATO_MAO);
      }
    }
  }

  /** Objetos se empurram (esferas de mesma massa; o segurado é fixo e só empurra). */
  private resolverColisoes(): void {
    const corpos: (Esfera & { o: Objeto })[] = this.objetos.map((o) => ({ o, pos: o.pos, vel: o.vel, raio: o.raio * o.escala }));
    for (let it = 0; it < ITERACOES_COLISAO; it++) {
      for (let i = 0; i < corpos.length; i++) {
        for (let j = i + 1; j < corpos.length; j++) {
          const a = corpos[i];
          const b = corpos[j];
          const fa = !!a.o.seguradoPor;
          const fb = !!b.o.seguradoPor;
          if (fa && fb) continue;
          if (fb) colidirEsferas(b, a, true);
          else colidirEsferas(a, b, fa);
        }
      }
    }
  }

  /** O laser de cada mão (para desenhar o raio e o cursor). */
  miras = new Map<string, Mira>();

  private atualizarMira(e: MaoEntrada, m: EstadoMao, t: number): void {
    if (!e.raio || m.segurando) {
      m.mira = null;
      this.miras.delete(e.id);
      return;
    }
    const livres = this.objetos
      .filter((o) => !o.seguradoPor)
      .map((o) => ({ id: o.id, pos: o.pos, raio: o.raio * o.escala * (1 + o.explosao) }));
    // Magnetismo só ao apontar (☝️); com a mão aberta, só o que o raio atinge de fato.
    const hit = mira(e.raio, livres, e.gesto === "APONTAR");
    // A mira "gruda" por um instante: ao fechar a mão, a forma muda e o raio se desloca
    // antes de o gesto de pegar ser confirmado pelo filtro.
    if (hit && !GESTOS_DE_SEGURAR.has(e.gesto)) {
      m.mira = hit.id;
      m.miraEm = t;
    } else if (!hit && t - m.miraEm > MIRA_GRUDA) {
      m.mira = null;
    }
    // O laser termina no objeto: no ponto atingido ou, pelo magnetismo, no centro dele.
    const { origem: o, dir: d } = e.raio;
    const alvoObj = hit && !hit.direto ? this.objeto(hit.id) : undefined;
    const dist = hit ? Math.max(0, hit.t) : ALCANCE_LASER;
    const fim: V3 = alvoObj ? [...alvoObj.pos] as V3 : [o[0] + d[0] * dist, o[1] + d[1] * dist, o[2] + d[2] * dist];
    this.miras.set(e.id, { id: m.mira, fim });
  }

  /** Objeto na mira de uma mão (destacado na cena). */
  miraDe(maoId: string): string | null {
    return this.maos.get(maoId)?.mira ?? null;
  }

  /** Posição e raio de um alvo (objeto ou `objeto/peça`), para pôr o cartão em cima dele. */
  posicaoAlvo(id: string): { pos: V3; raio: number } | null {
    const [objetoId, pecaId] = id.split("/");
    const o = this.objeto(objetoId);
    if (!o) return null;
    const peca = pecaId && o.montagem ? MONTAGENS[o.montagem]?.pecas.find((p) => p.id === pecaId) : undefined;
    return peca ? { pos: posicaoPeca(o, peca), raio: peca.raio * o.escala } : { pos: o.pos, raio: o.raio * o.escala * (1 + o.explosao) };
  }

  /** Alvos para apontar: objetos com informação e, nos conjuntos abertos, cada peça. */
  alvosApontaveis(): Alvo[] {
    const alvos: Alvo[] = [];
    for (const o of this.objetos) {
      const montagem = o.montagem ? MONTAGENS[o.montagem] : undefined;
      if (montagem && o.explosao >= ABERTURA_PARA_PECAS) {
        for (const p of montagem.pecas) alvos.push({ id: `${o.id}/${p.id}`, pos: posicaoPeca(o, p), raio: p.raio * o.escala });
      } else if (o.info) {
        alvos.push({ id: o.id, pos: o.pos, raio: o.raio * o.escala });
      }
    }
    return alvos;
  }

  /** Seleção por permanência (todas as mãos juntas) e o texto do cartão. */
  private atualizarInfo(t: number): void {
    const primeiro = [...this.apontado.values()][0];
    const progresso = this.permanencia.atualizar(t, primeiro?.id ?? null, primeiro?.tempo);
    for (const a of this.apontado.values()) a.progresso = progresso;
    const sel = this.permanencia.selecionado;
    if (!sel) {
      this.info = null;
      return;
    }
    if (this.info?.id === sel) return;
    const [objetoId, pecaId] = sel.split("/");
    const obj = this.objeto(objetoId);
    const peca = pecaId && obj?.montagem ? MONTAGENS[obj.montagem]?.pecas.find((p) => p.id === pecaId) : undefined;
    const fonte = peca ? { titulo: peca.nome, texto: peca.funcao } : obj?.info;
    this.info = fonte ? { id: sel, objetoId, ...fonte } : null;
  }

  /**
   * Duas mãos sobre o mesmo objeto:
   * - objeto comum, duas pinças: afastar/aproximar muda o TAMANHO;
   * - conjunto `explodivel`, duas pinças OU duas mãos abertas: afastar ABRE (vista explodida)
   *   e aproximar remonta. A abertura fica como estava quando as mãos saem.
   */
  private atualizarEscala(entradas: MaoEntrada[]): void {
    const pincas = entradas.filter((e) => e.gesto === "PINCA");
    const abertas = entradas.filter((e) => e.gesto === "ABERTA");
    const par = this.escalando
      ? entradas.filter((e) => this.escalando!.maos.includes(e.id) && e.gesto === this.escalando!.gesto)
      : pincas.length >= 2 ? pincas : abertas;
    if (par.length < 2) {
      if (this.escalando) this.encerrarEscala(entradas);
      return;
    }
    const [a, b] = par;
    const dAB = dist(a.pos, b.pos);
    if (this.escalando) {
      const est = this.escalando;
      const obj = this.objeto(est.objeto);
      if (!obj) {
        this.encerrarEscala(entradas);
        return;
      }
      if (est.modo === "abrir") {
        obj.explosao = Math.min(1, Math.max(0, est.explosao0 + (dAB / est.d0 - 1) * GANHO_ABERTURA));
      } else {
        const alvo = est.escala0 * (dAB / est.d0);
        obj.escala = Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, alvo));
        obj.pos = [(a.pos[0] + b.pos[0]) / 2, (a.pos[1] + b.pos[1]) / 2, (a.pos[2] + b.pos[2]) / 2];
      }
      obj.vel = [0, 0, 0];
      return;
    }
    if (a.gesto === "ABERTA") {
      // Mãos abertas só abrem conjuntos, e só com as duas perto do mesmo conjunto.
      const obj = this.objetos.find(
        (o) => o.explodivel && !o.seguradoPor && dist(a.pos, o.pos) < this.alcance(o) * 1.6 && dist(b.pos, o.pos) < this.alcance(o) * 1.6,
      );
      if (!obj || dAB < 1e-6) return;
      obj.seguradoPor = `${a.id}+${b.id}`;
      this.escalando = { objeto: obj.id, maos: [a.id, b.id], d0: dAB, escala0: obj.escala, modo: "abrir", gesto: "ABERTA", explosao0: obj.explosao };
      return;
    }
    // Começa a escalar se uma mão já segura um objeto e a outra pinça perto dele,
    // ou se as duas pinças estão perto do mesmo objeto.
    const ma = this.maos.get(a.id)!;
    const mb = this.maos.get(b.id)!;
    let obj = ma.segurando ? this.objeto(ma.segurando) : mb.segurando ? this.objeto(mb.segurando) : undefined;
    if (!obj) {
      const pa = this.maisProximoLivre(a.pos);
      const pb = this.maisProximoLivre(b.pos);
      if (pa && pa === pb) obj = pa;
    } else {
      const outra = ma.segurando ? b : a;
      if (dist(outra.pos, obj.pos) > this.alcance(obj) * 1.5) obj = undefined;
    }
    if (!obj || dAB < 1e-6) return;
    for (const m of [ma, mb]) m.segurando = null;
    obj.seguradoPor = `${a.id}+${b.id}`;
    this.escalando = {
      objeto: obj.id, maos: [a.id, b.id], d0: dAB, escala0: obj.escala,
      modo: obj.explodivel ? "abrir" : "escala", gesto: "PINCA", explosao0: obj.explosao,
    };
  }

  private encerrarEscala(entradas: MaoEntrada[]): void {
    const e = this.escalando!;
    const obj = this.objeto(e.objeto);
    this.escalando = null;
    if (!obj) return;
    obj.seguradoPor = null;
    if (e.modo === "abrir") return; // o conjunto fica onde está, aberto como ficou
    // Se uma das mãos continua segurando, ela fica com o objeto.
    for (const ent of entradas) {
      const m = this.maos.get(ent.id);
      if (m && e.maos.includes(ent.id) && GESTOS_DE_SEGURAR.has(ent.gesto)) {
        obj.seguradoPor = ent.id;
        m.segurando = obj.id;
        m.offset = sub(obj.pos, ent.pos);
        m.anguloAnt = ent.angulo;
        if (ent.giro !== undefined) m.giroAnt = ent.giro;
        return;
      }
    }
  }

  private soltar(m: EstadoMao, t: number): void {
    if (!m.segurando) return;
    const obj = this.objeto(m.segurando);
    m.segurando = null;
    if (!obj) return;
    obj.seguradoPor = null;
    const h = m.historico;
    if (h.length >= 2) {
      obj.vel = velocidade(h).map((v) => Math.max(-VEL_MAX, Math.min(VEL_MAX, v * FATOR_ARREMESSO))) as V3;
      const dt = Math.max(h[h.length - 1].t - h[0].t, 1e-3);
      obj.velAng = difAngulo(h[h.length - 1].angulo, h[0].angulo) / dt;
    }
    void t;
  }

  /** Alcance para pegar: cresce com a abertura (o conjunto aberto ocupa mais espaço). */
  private alcance(o: Objeto): number {
    return o.raio * o.escala * (1 + o.explosao) + ALCANCE_EXTRA;
  }

  /** Objeto livre ao alcance desta posição (para destacar na tela). */
  alvoAlcancavel(pos: V3): Objeto | null {
    return this.maisProximoLivre(pos);
  }

  private maisProximoLivre(pos: V3): Objeto | null {
    let melhor: Objeto | null = null;
    let melhorD = Infinity;
    for (const o of this.objetos) {
      if (o.seguradoPor) continue;
      const d = dist(pos, o.pos);
      if (d < this.alcance(o) && d < melhorD) [melhor, melhorD] = [o, d];
    }
    return melhor;
  }

  objeto(id: string): Objeto | undefined {
    return this.objetos.find((o) => o.id === id);
  }

  segurando(maoId: string): string | null {
    return this.maos.get(maoId)?.segurando ?? null;
  }
}
