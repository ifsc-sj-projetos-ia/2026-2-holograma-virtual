"use client";

import { useFrame, type RootState } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import * as THREE from "three";

import { inversaRigida, pontosNoMundo, type VistaCamera } from "@/lib/maoMetrica";
import { METROS_POR_UNIDADE, posicionarPalco, type Palco } from "@/lib/palcoAR";
import type { RastreadorAssincrono } from "@/lib/rastreadorAssincrono";
import type { SessaoMaos } from "@/lib/sessaoMaos";
import type { V3 } from "@/lib/tipos";

/** Distância entre os olhos (tela dividida do Cardboard). */
const IPD = 0.064;
/** Largura da imagem enviada ao MediaPipe (a altura segue a proporção da câmera). */
const LARGURA_DETECCAO = 480;

/** Pedidos da interface para o laço do XR (lidos e zerados a cada quadro). */
export interface ControleAR {
  estereo: boolean;
  ajusteAltura: number;
  reposicionar: boolean;
  /**
   * Tamanho da mão em relação à de um adulto. A forma "real" que o MediaPipe estima fica perto
   * de uma mão adulta; numa mão de criança (≈ 0,75) a mão pareceria mais longe do que está.
   */
  tamanhoMao: number;
  /** Fundo virtual (VR): esconde a câmera com a cúpula do CeuVR. */
  virtual: boolean;
  /** O espaço de referência tem o chão real em y = 0 (local-floor). */
  temChao: boolean;
  // ---- saídas do laço, lidas pela interface ----
  /** "procurando": o ARCore ainda não estabilizou (a mesa ainda não apareceu). */
  status: "procurando" | "pronto";
  /** Direção (rad, na tela: 0 = direita, π/2 = cima) até a mesa quando ela está fora da vista; null se visível. */
  seta: number | null;
  /** Diagnóstico do laço (mostrado no painel): contadores, caminho de desenho e último erro. */
  debug: { quadros: number; desenhos: number; leituras: number; caminho: string; alvo: string; mesa: string; erro: string };
}

/** Quadros seguidos com rastreamento real (não estimado) antes de pôr a mesa. */
const QUADROS_ESTAVEIS = 20;
/** Se o rastreamento não estabilizar, a mesa aparece mesmo assim depois disto (≈ 3 s a 30 fps). */
const QUADROS_LIMITE = 90;

interface Fundo {
  cena: THREE.Scene;
  material: THREE.MeshBasicMaterial;
  camera: THREE.Camera;
}

/** Fundo com a imagem da câmera (para a leitura do MediaPipe e para a tela dividida). */
function criarFundo(): Fundo {
  const material = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false });
  const cena = new THREE.Scene();
  cena.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  return { cena, material, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
}

function criarOlho(): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera();
  c.matrixAutoUpdate = false;
  c.matrixWorldAutoUpdate = false;
  return c;
}

/** Câmera física da sessão (WebXR Raw Camera Access; ainda fora dos tipos do TypeScript). */
type CameraXR = { width: number; height: number };
type QuadroComAncora = XRFrame & {
  createAnchor?: (pose: XRRigidTransform, espaco: XRSpace) => Promise<XRAnchor>;
};

/**
 * Laço de cada quadro do AR (prioridade 1: assume a renderização do R3F):
 * 1. posiciona o palco (a cena do jogo) no mundo real, preso a uma âncora do ARCore;
 * 2. lê a imagem da câmera da GPU e envia ao MediaPipe (no worker), guardando a câmera
 *    daquele instante para projetar a mão quando o resultado voltar;
 * 3. avança a física;
 * 4. desenha: tela única (o sistema mostra a câmera atrás) ou dividida (Cardboard).
 */
export default function RenderizadorAR({ sessaoRef, palcoRef, ceuRef, controleRef, rastreador }: {
  sessaoRef: RefObject<SessaoMaos>;
  palcoRef: RefObject<THREE.Group | null>;
  ceuRef: RefObject<THREE.Group | null>;
  controleRef: RefObject<ControleAR>;
  rastreador: RastreadorAssincrono | null;
}) {
  const ex = useRef({
    palco: null as Palco | null,
    ancora: null as XRAnchor | null,
    criandoAncora: false,
    vistas: new Map<number, VistaCamera>(),
    alvoLeitura: null as THREE.WebGLRenderTarget | null,
    pixels: null as Uint8ClampedArray | null,
    fundo: null as Fundo | null,
    olho: null as THREE.PerspectiveCamera | null,
    camera: null as THREE.PerspectiveCamera | null,
    /** Alvo de desenho da sessão XR, guardado no INÍCIO do quadro (ver o useFrame de prioridade −1000). */
    alvoXR: null as THREE.WebGLRenderTarget | null,
    estaveis: 0,
    quadros: 0,
    chaoY: null as number | null,
    /** Sessão XR do estado acima: ao entrar de novo, tudo recomeça (âncora e mesa são da sessão). */
    sessao: null as XRSession | null,
    alvoPos: new THREE.Vector3(),
    alvoRot: new THREE.Quaternion(),
    palcoPosto: false,
  });

  const quadro = (state: RootState, delta: number, frame?: XRFrame) => {
    const gl = state.gl;
    const s = sessaoRef.current;
    const e = ex.current;
    const controle = controleRef.current;
    const palco = palcoRef.current;
    if (!frame || !gl.xr.isPresenting || !palco) {
      gl.render(state.scene, state.camera); // fora da sessão: prévia normal
      return;
    }
    // Nova sessão (saiu e entrou de novo): a âncora e a posição da mesa eram da sessão
    // anterior — consultar a âncora antiga lança erro a cada quadro no Chrome do Android.
    const sessaoAtual = gl.xr.getSession();
    if (e.sessao !== sessaoAtual) {
      Object.assign(e, { palco: null, ancora: null, criandoAncora: false, estaveis: 0, quadros: 0, chaoY: null, sessao: sessaoAtual, palcoPosto: false });
      e.vistas.clear();
      Object.assign(controle.debug, { quadros: 0, desenhos: 0, leituras: 0, erro: "" });
    }
    const dbg = controle.debug;
    dbg.quadros++;
    const ref = gl.xr.getReferenceSpace();
    const pose = ref && frame.getViewerPose(ref);
    if (!pose) return;
    const view = pose.views[0];
    const fundo = (e.fundo ??= criarFundo());
    const olho = (e.olho ??= criarOlho());

    // 0. Espera o ARCore rastrear de verdade: na pose "estimada" o mundo ainda vai pular.
    e.estaveis = pose.emulatedPosition ? 0 : e.estaveis + 1;
    e.quadros++;
    const pronto = e.palco !== null || e.estaveis >= QUADROS_ESTAVEIS || e.quadros >= QUADROS_LIMITE;
    controle.status = pronto ? "pronto" : "procurando";
    palco.visible = pronto;
    const olhoY = pose.transform.position.y;
    e.chaoY ??= controle.temChao ? 0 : olhoY - 1.5; // sem chão real: estimado 1,5 m abaixo dos olhos
    const ceu = ceuRef.current;
    if (ceu) {
      const p = pose.transform.position;
      ceu.position.set(p.x, e.chaoY, p.z);
    }

    // 1. Palco: posicionado à frente quando o rastreamento estabiliza (ou ao pedir), preso a uma âncora.
    if (pronto && (!e.palco || controle.reposicionar)) {
      controle.reposicionar = false;
      const m = pose.transform.matrix;
      const p = pose.transform.position;
      e.palco = posicionarPalco([p.x, p.y, p.z], [-m[8], -m[9], -m[10]], 0);
      e.palcoPosto = false; // reposicionar vai direto, sem deslizar
      e.ancora?.delete();
      e.ancora = null;
      const criar = (frame as QuadroComAncora).createAnchor;
      if (criar && !e.criandoAncora) {
        e.criandoAncora = true;
        const [x, y, z] = e.palco.pos;
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, e.palco.yaw, 0));
        criar.call(frame, new XRRigidTransform({ x, y, z }, { x: q.x, y: q.y, z: q.z, w: q.w }), ref)
          .then((a) => (e.ancora = a))
          .catch(() => undefined)
          .finally(() => (e.criandoAncora = false));
      }
    }
    const daAncora = e.ancora && frame.getPose(e.ancora.anchorSpace, ref);
    if (e.palco) {
      // Alvo: a âncora (que o ARCore corrige quando refina o mapa) ou a posição inicial.
      const alvoPos = e.alvoPos;
      const alvoRot = e.alvoRot;
      if (daAncora) {
        const { position: p, orientation: o } = daAncora.transform;
        alvoPos.set(p.x, p.y + controle.ajusteAltura, p.z);
        alvoRot.set(o.x, o.y, o.z, o.w);
      } else {
        alvoPos.set(e.palco.pos[0], e.palco.pos[1] + controle.ajusteAltura, e.palco.pos[2]);
        alvoRot.setFromEuler(new THREE.Euler(0, e.palco.yaw, 0));
      }
      // Desliza até o alvo em vez de pular (correções do ARCore viram um ajuste suave). Saltos
      // grandes (mesa reposicionada) e o primeiro quadro vão direto.
      if (!e.palcoPosto || palco.position.distanceTo(alvoPos) > 0.5) {
        palco.position.copy(alvoPos);
        palco.quaternion.copy(alvoRot);
        e.palcoPosto = true;
      } else {
        const k = 1 - Math.exp(-delta / 0.35); // ~0,35 s de constante de tempo
        palco.position.lerp(alvoPos, k);
        palco.quaternion.slerp(alvoRot, k);
      }
    }
    palco.scale.setScalar(METROS_POR_UNIDADE);
    palco.updateMatrixWorld(true);
    // Olho em unidades da cena (origem do raio de apontar e do laser das mãos).
    if (e.palco) {
      const inv = inversaRigida(palco.matrixWorld.elements);
      const o = pose.transform.position;
      s.olho = [
        inv[0] * o.x + inv[4] * o.y + inv[8] * o.z + inv[12],
        inv[1] * o.x + inv[5] * o.y + inv[9] * o.z + inv[13],
        inv[2] * o.x + inv[6] * o.y + inv[10] * o.z + inv[14],
      ];
      // Direção do olhar (o −z da cabeça), levada para a cena (só a rotação).
      const m = pose.transform.matrix;
      const [fx, fy, fz] = [-m[8], -m[9], -m[10]];
      const f: V3 = [inv[0] * fx + inv[4] * fy + inv[8] * fz, inv[1] * fx + inv[5] * fy + inv[9] * fz, inv[2] * fx + inv[6] * fy + inv[10] * fz];
      const nf = Math.hypot(...f) || 1;
      s.cabeca = { frente: [f[0] / nf, f[1] / nf, f[2] / nf], metrosPorUnidade: METROS_POR_UNIDADE };
    }
    controle.seta = e.palco ? direcaoForaDaVista(palco.position, pose.transform.matrix, view.projectionMatrix) : null;

    // 2. Imagem da câmera → MediaPipe (só quando o detector está livre: nunca acumula atraso).
    const camXR = (view as XRView & { camera?: CameraXR }).camera;
    const tex = camXR ? gl.xr.getCameraTexture(camXR as unknown as Parameters<typeof gl.xr.getCameraTexture>[0]) : undefined;
    if (tex && fundo.material.map !== tex) {
      fundo.material.map = tex;
      fundo.material.needsUpdate = true;
    }
    // O alvo guardado no início do quadro: outros componentes (ex.: sombras do drei) desenham
    // em alvos próprios e terminam com setRenderTarget(null), o que tiraria a cena da sessão.
    const alvoXR = e.alvoXR;
    gl.setRenderTarget(alvoXR);
    if (tex && camXR && rastreador && !rastreador.ocupado) {
      const W = LARGURA_DETECCAO;
      const H = Math.round((W * camXR.height) / camXR.width);
      if (!e.alvoLeitura || e.alvoLeitura.height !== H) {
        e.alvoLeitura?.dispose();
        e.alvoLeitura = new THREE.WebGLRenderTarget(W, H);
        e.pixels = new Uint8ClampedArray(W * H * 4);
      }
      // v invertido: readPixels devolve as linhas de baixo para cima; assim já saem na ordem certa.
      tex.offset.set(0, 1);
      tex.repeat.set(1, -1);
      gl.xr.enabled = false;
      gl.setRenderTarget(e.alvoLeitura);
      gl.render(fundo.cena, fundo.camera);
      gl.readRenderTargetPixels(e.alvoLeitura, 0, 0, W, H, e.pixels!);
      gl.setRenderTarget(alvoXR);
      gl.xr.enabled = true;
      const t = performance.now();
      e.vistas.set(t, { projecao: Float32Array.from(view.projectionMatrix), pose: Float32Array.from(pose.transform.matrix) });
      for (const k of e.vistas.keys()) if (t - k > 1500) e.vistas.delete(k);
      rastreador.enviarImagem(new ImageData(e.pixels!.slice(), W, H), t);
      dbg.leituras++;
    }
    // A mão detectada volta (no worker) com o mesmo t: projeta pela câmera daquele instante.
    s.projetor = (pts, forma, t) => {
      const vista = e.vistas.get(t);
      if (!vista || !forma) return null;
      const k = controle.tamanhoMao;
      const mundo = pontosNoMundo(pts, k === 1 ? forma : forma.map((p) => ({ x: p.x * k, y: p.y * k, z: (p.z ?? 0) * k })), vista);
      if (!mundo) return null;
      const inv = inversaRigida(palco.matrixWorld.elements);
      return mundo.map(([x, y, z]) => [
        inv[0] * x + inv[4] * y + inv[8] * z + inv[12],
        inv[1] * x + inv[5] * y + inv[9] * z + inv[13],
        inv[2] * x + inv[6] * y + inv[10] * z + inv[14],
      ] as V3);
    };

    // 3. Física
    s.quadros.push(performance.now());
    if (s.quadros.length > 30) s.quadros.shift();
    s.interacao.simular(Math.min(delta, 0.05));

    // 4. Desenho
    dbg.alvo = alvoXR ? `${alvoXR.width}×${alvoXR.height}` : "nenhum";
    const p = pose.transform.position;
    dbg.mesa = e.palco
      ? `${palco.visible ? "visível" : "oculta"} a ${Math.hypot(palco.position.x - p.x, palco.position.z - p.z).toFixed(2)} m, ${(palco.position.y - p.y).toFixed(2)} m em y`
      : "ainda não posicionada";
    if (controle.estereo && alvoXR) {
      dbg.caminho = "dividida";
      desenharEstereo(gl, alvoXR, view, pose, state.scene, fundo, olho, !!tex && !controle.virtual);
    } else {
      // Tela única: câmera própria (o three a troca pela câmera do XR), como no diagnóstico.
      dbg.caminho = "única";
      const camera = (e.camera ??= new THREE.PerspectiveCamera(60, 1, 0.01, 60));
      gl.render(state.scene, camera); // o sistema desenha a imagem da câmera atrás
    }
    dbg.desenhos++;
  };

  // Roda ANTES de todos os outros useFrame: guarda o alvo que o three acabou de ligar à sessão XR.
  useFrame((state) => {
    ex.current.alvoXR = state.gl.xr.isPresenting ? state.gl.getRenderTarget() : null;
  }, -1000);

  useFrame((state, delta, frame?: XRFrame) => {
    try {
      quadro(state, delta, frame);
    } catch (erro) {
      // Um erro aqui pararia o desenho de todos os quadros: registra e segue.
      controleRef.current.debug.erro = erro instanceof Error ? `${erro.name}: ${erro.message}` : String(erro);
      console.error(erro);
    }
  }, 1);


  return null;
}

/**
 * Se o ponto `alvo` (mundo) está fora da tela, a direção na tela até ele (rad; 0 = direita,
 * π/2 = cima); se está visível, null. Atrás de quem olha, aponta para o lado mais curto.
 */
function direcaoForaDaVista(alvo: THREE.Vector3, pose: Float32Array, projecao: Float32Array): number | null {
  const v = alvo.clone().applyMatrix4(new THREE.Matrix4().fromArray(pose).invert());
  const atras = v.z > 0;
  const x = (projecao[0] * v.x) / Math.max(Math.abs(v.z), 1e-3);
  const y = (projecao[5] * v.y) / Math.max(Math.abs(v.z), 1e-3);
  if (!atras && Math.abs(x) < 0.85 && Math.abs(y) < 0.85) return null;
  return atras ? (v.x >= 0 ? 0 : Math.PI) : Math.atan2(y, x);
}

/**
 * Tela dividida dentro da sessão AR: em cada metade, o recorte central da imagem da câmera
 * e a cena vista de um olho (±IPD/2). A projeção de cada olho é a da câmera do celular com o
 * campo horizontal reduzido à metade, para casar com o recorte.
 */
function desenharEstereo(
  gl: THREE.WebGLRenderer, alvo: THREE.WebGLRenderTarget, view: XRView, pose: XRViewerPose, cena: THREE.Object3D,
  fundo: Fundo, olho: THREE.PerspectiveCamera,
  temCamera: boolean,
) {
  const W = alvo.width;
  const H = alvo.height;
  const P = new THREE.Matrix4().fromArray(view.projectionMatrix);
  P.elements[0] *= 2;
  const poseM = new THREE.Matrix4().fromArray(pose.transform.matrix);
  gl.xr.enabled = false;
  const autoClear = gl.autoClear;
  gl.autoClear = false;
  gl.setRenderTarget(alvo);
  gl.clear();
  for (let lado = 0; lado < 2; lado++) {
    alvo.viewport.set((lado * W) / 2, 0, W / 2, H);
    alvo.scissor.set((lado * W) / 2, 0, W / 2, H);
    alvo.scissorTest = true;
    gl.setRenderTarget(alvo);
    if (temCamera && fundo.material.map) {
      fundo.material.map.offset.set(0.25, 0);
      fundo.material.map.repeat.set(0.5, 1);
      gl.render(fundo.cena, fundo.camera);
    }
    gl.clearDepth();
    olho.matrixWorld.copy(poseM).multiply(new THREE.Matrix4().makeTranslation((lado === 0 ? -1 : 1) * IPD / 2, 0, 0));
    olho.matrixWorldInverse.copy(olho.matrixWorld).invert();
    olho.projectionMatrix.copy(P);
    olho.projectionMatrixInverse.copy(P).invert();
    gl.render(cena, olho);
  }
  alvo.viewport.set(0, 0, W, H);
  alvo.scissor.set(0, 0, W, H);
  alvo.scissorTest = false;
  gl.setRenderTarget(alvo);
  gl.autoClear = autoClear;
  gl.xr.enabled = true;
}
