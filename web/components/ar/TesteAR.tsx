"use client";

import type { HandLandmarker } from "@mediapipe/tasks-vision";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

import { criarRastreador } from "@/lib/rastreador";
import styles from "./TesteAR.module.css";

/**
 * A0 — diagnóstico de AR 6DoF (WebXR + ARCore) no celular. Responde, no aparelho do usuário:
 * - a sessão `immersive-ar` abre? quais recursos vieram (camera-access, local-floor, hit-test)?
 * - os objetos ficam presos ao mundo ao caminhar (6DoF)?
 * - dá para desenhar em TELA DIVIDIDA (Cardboard) dentro da sessão?
 * - a imagem da câmera chega ao MediaPipe? quanto custa (leitura + detecção)?
 * - os pontos da mão desenhados ficam alinhados com a mão real?
 * Tudo em three.js puro, sem React no laço de renderização.
 */

type Linha = [string, string];
/** Câmera física da sessão (WebXR Raw Camera Access). */
type CameraXR = { width: number; height: number };

const LARGURA_LEITURA = 640;
const ALTURA_LEITURA = 360;
const IPD = 0.064;

export default function TesteAR() {
  const overlay = useRef<HTMLDivElement>(null);
  const desenho = useRef<HTMLCanvasElement>(null);
  const controle = useRef({ estereo: false, reposicionar: false, sair: () => {} });
  const [suporte, setSuporte] = useState<Linha[]>([]);
  const [aoVivo, setAoVivo] = useState<Linha[]>([]);
  const [emSessao, setEmSessao] = useState(false);
  const [estereo, setEstereo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    (async () => {
      const xr = navigator.xr;
      const ar = xr ? await xr.isSessionSupported("immersive-ar").catch(() => false) : false;
      const binding = typeof XRWebGLBinding !== "undefined";
      setSuporte([
        ["navegador", navigator.userAgent],
        ["tela", `${screen.width}×${screen.height} @${devicePixelRatio}x`],
        ["WebXR", xr ? "sim" : "NÃO"],
        ["immersive-ar", ar ? "sim" : "NÃO"],
        ["XRWebGLBinding (câmera)", binding && "getCameraImage" in XRWebGLBinding.prototype ? "sim" : "NÃO"],
      ]);
    })();
  }, []);

  function iniciar() {
    setErro(null);
    const xr = navigator.xr;
    if (!xr || !overlay.current) return setErro("WebXR indisponível: use o Chrome no Android.");
    // requestSession DENTRO do toque, antes de qualquer await (senão o navegador recusa).
    xr.requestSession("immersive-ar", {
      requiredFeatures: ["local"],
      optionalFeatures: ["local-floor", "camera-access", "hit-test", "dom-overlay"],
      domOverlay: { root: overlay.current },
    })
      .then((s) => rodar(s))
      .catch((e) => setErro(`Não abriu a sessão AR: ${e instanceof Error ? e.message : String(e)}`));
  }

  async function rodar(sessao: XRSession) {
    setEmSessao(true);
    const recursos = [...((sessao as XRSession & { enabledFeatures?: string[] }).enabledFeatures ?? [])];
    const temChao = recursos.includes("local-floor");
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(devicePixelRatio);
    renderer.setSize(innerWidth, innerHeight);
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType(temChao ? "local-floor" : "local");
    await renderer.xr.setSession(sessao);

    // Taxa de quadros: pede a maior que o aparelho oferecer (60 fps, se houver).
    const comTaxa = sessao as XRSession & {
      supportedFrameRates?: Float32Array; frameRate?: number; updateTargetFrameRate?: (t: number) => Promise<void>;
    };
    const taxas = comTaxa.supportedFrameRates ? [...comTaxa.supportedFrameRates] : [];
    if (taxas.length && comTaxa.updateTargetFrameRate) {
      await comTaxa.updateTargetFrameRate(Math.max(...taxas)).catch(() => undefined);
    }

    // Cena de teste: 3 cubos 1 m à frente (criados na primeira pose) e um anel no chão.
    const cena = new THREE.Scene();
    cena.add(new THREE.HemisphereLight(0xffffff, 0x334155, 2.5));
    const cubos = new THREE.Group();
    const cores = [0xef4444, 0xfacc15, 0x38bdf8];
    cores.forEach((c, i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshStandardMaterial({ color: c }));
      m.position.set((i - 1) * 0.25, 0, 0);
      cubos.add(m);
    });
    cubos.visible = false;
    cena.add(cubos);

    // Fundo com a imagem da câmera (para o modo estéreo e para a leitura do MediaPipe).
    const matFundo = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false });
    const fundo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matFundo);
    const cenaFundo = new THREE.Scene();
    cenaFundo.add(fundo);
    const camFundo = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const alvoLeitura = new THREE.WebGLRenderTarget(LARGURA_LEITURA, ALTURA_LEITURA);
    const pixels = new Uint8Array(LARGURA_LEITURA * ALTURA_LEITURA * 4);
    const imagem = new ImageData(LARGURA_LEITURA, ALTURA_LEITURA);
    const olho = new THREE.PerspectiveCamera();
    // Câmera comum para o modo mono: o three a substitui pela câmera do XR a cada quadro.
    const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.01, 50);

    let detector: HandLandmarker | null = null;
    criarRastreador(2, "GPU").then((r) => (detector = r.detector)).catch(() => undefined);

    const m = { quadros: 0, inicio: performance.now(), msLeitura: 0, msDeteccao: 0, maos: 0, cameraTam: "—", alturaOlho: 0, tex: false };
    let pontos: { x: number; y: number }[][] = [];
    let quadro = 0;

    controle.current.sair = () => void sessao.end();
    sessao.addEventListener("end", () => {
      renderer.setAnimationLoop(null);
      renderer.dispose();
      setEmSessao(false);
    });

    renderer.setAnimationLoop((_t, frame?: XRFrame) => {
      if (!frame) return;
      const ref = renderer.xr.getReferenceSpace();
      const pose = ref && frame.getViewerPose(ref);
      if (!pose) return;
      const view = pose.views[0];
      m.alturaOlho = pose.transform.position.y;
      quadro++;
      m.quadros++;

      if (!cubos.visible || controle.current.reposicionar) {
        controle.current.reposicionar = false;
        // 1 m à frente do olhar inicial, 35 cm abaixo dos olhos: presos ao MUNDO daí em diante.
        const p = pose.transform.position;
        const q = pose.transform.orientation;
        const frente = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w));
        frente.y = 0;
        frente.normalize();
        cubos.position.set(p.x + frente.x, p.y - 0.35, p.z + frente.z);
        cubos.lookAt(p.x, p.y - 0.35, p.z);
        cubos.visible = true;
      }

      // Imagem da câmera (camera-access): vira textura do fundo e, a cada 2 quadros, vai ao MediaPipe.
      // XRView.camera (camera-access) ainda não está nos tipos do TypeScript.
      const camXR = (view as XRView & { camera?: CameraXR }).camera;
      const tex = camXR ? renderer.xr.getCameraTexture(camXR as unknown as Parameters<typeof renderer.xr.getCameraTexture>[0]) : null;
      m.tex = !!tex;
      if (camXR) m.cameraTam = `${camXR.width}×${camXR.height}`;
      if (tex && matFundo.map !== tex) {
        matFundo.map = tex;
        matFundo.needsUpdate = true;
      }
      const alvoXR = renderer.getRenderTarget();

      if (tex && detector && quadro % 2 === 0) {
        const t0 = performance.now();
        renderer.xr.enabled = false;
        fundo.material.map!.offset.set(0, 0);
        fundo.material.map!.repeat.set(1, 1);
        renderer.setRenderTarget(alvoLeitura);
        renderer.render(cenaFundo, camFundo);
        renderer.readRenderTargetPixels(alvoLeitura, 0, 0, LARGURA_LEITURA, ALTURA_LEITURA, pixels);
        renderer.setRenderTarget(alvoXR);
        renderer.xr.enabled = true;
        // readPixels vem de baixo para cima: inverte as linhas (senão y e esquerda/direita trocam).
        const linha = LARGURA_LEITURA * 4;
        for (let y = 0; y < ALTURA_LEITURA; y++) {
          imagem.data.set(pixels.subarray((ALTURA_LEITURA - 1 - y) * linha, (ALTURA_LEITURA - y) * linha), y * linha);
        }
        const t1 = performance.now();
        const res = detector.detectForVideo(imagem, t1);
        const t2 = performance.now();
        m.msLeitura = 0.8 * m.msLeitura + 0.2 * (t1 - t0);
        m.msDeteccao = 0.8 * m.msDeteccao + 0.2 * (t2 - t1);
        m.maos = res.landmarks.length;
        pontos = res.landmarks;
      }

      if (!controle.current.estereo || !alvoXR) {
        renderer.render(cena, camera); // mono: o sistema desenha a imagem da câmera atrás
      } else {
        desenharEstereo(renderer, alvoXR, view, pose, cena, cenaFundo, camFundo, olho, !!tex);
      }
      desenharPontos(desenho.current, pontos, controle.current.estereo);
    });

    // Diagnóstico ao vivo, uma vez por segundo.
    const relogio = setInterval(() => {
      const s = (performance.now() - m.inicio) / 1000;
      setAoVivo([
        ["recursos", recursos.join(", ") || "—"],
        ["FPS", `${(m.quadros / s).toFixed(0)} (taxas oferecidas: ${taxas.length ? taxas.join(", ") : "não informadas"}; pedida: ${comTaxa.frameRate ?? "—"})`],
        ["altura dos olhos", `${m.alturaOlho.toFixed(2)} m (${temChao ? "do chão" : "relativa ao início"})`],
        ["imagem da câmera", m.tex ? m.cameraTam : "indisponível"],
        ["cubos", cubos.visible ? `em ${cubos.position.toArray().map((v) => v.toFixed(2)).join(", ")}` : "ainda não"],
        ["leitura da imagem", `${m.msLeitura.toFixed(1)} ms`],
        ["detecção MediaPipe", detector ? `${m.msDeteccao.toFixed(1)} ms · mãos: ${m.maos}` : "carregando…"],
      ]);
      m.quadros = 0;
      m.inicio = performance.now();
    }, 1000);
    sessao.addEventListener("end", () => clearInterval(relogio));
  }

  function alternarEstereo() {
    controle.current.estereo = !controle.current.estereo;
    setEstereo(controle.current.estereo);
  }

  const texto = [...suporte, ...aoVivo].map(([k, v]) => `${k}: ${v}`).join("\n") + (erro ? `\nerro: ${erro}` : "");

  return (
    <main className={styles.raiz}>
      <div ref={overlay} className={emSessao ? styles.overlay : styles.overlayOculto}>
        <canvas ref={desenho} className={styles.desenho} />
        {emSessao && (
          <div className={styles.painel}>
            <Tabela linhas={aoVivo} />
            <div className={styles.botoes}>
              <button onClick={alternarEstereo}>{estereo ? "Tela única" : "Tela dividida"}</button>
              <button onClick={() => (controle.current.reposicionar = true)}>Cubos à frente</button>
              <button onClick={() => controle.current.sair()}>Sair</button>
            </div>
          </div>
        )}
      </div>

      {!emSessao && (
        <section className={styles.cartao}>
          <h1>Teste de AR 6DoF</h1>
          <p>
            Abra no <b>Chrome</b> do Android (não no Samsung Internet). Toque em iniciar, aponte o celular para o chão
            por alguns segundos e depois <b>caminhe</b>: os três cubos devem ficar parados no mesmo lugar. Mostre a mão
            para a câmera: os pontinhos devem cair em cima dela. Teste também a tela dividida.
          </p>
          <button className={styles.primario} onClick={iniciar}>Iniciar teste AR</button>
          {erro && <p className={styles.erro}>{erro}</p>}
          <Tabela linhas={[...suporte, ...aoVivo]} />
          <button
            onClick={() => navigator.clipboard?.writeText(texto).then(() => setCopiado(true)).catch(() => setCopiado(false))}
          >
            {copiado ? "Copiado!" : "Copiar diagnóstico"}
          </button>
          <Link href="/">← Início</Link>
        </section>
      )}
    </main>
  );
}

function Tabela({ linhas }: { linhas: Linha[] }) {
  return (
    <dl className={styles.tabela}>
      {linhas.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Tela dividida dentro da sessão AR: em cada metade, a imagem da câmera (recorte central)
 * e a cena vista de um olho (±IPD/2). A projeção de cada olho é a da câmera do celular com o
 * campo horizontal reduzido à metade da tela, para casar com o recorte da imagem.
 */
function desenharEstereo(
  renderer: THREE.WebGLRenderer, alvo: THREE.WebGLRenderTarget, view: XRView, pose: XRViewerPose,
  cena: THREE.Scene, cenaFundo: THREE.Scene, camFundo: THREE.Camera, olho: THREE.PerspectiveCamera, temCamera: boolean,
) {
  const W = alvo.width;
  const H = alvo.height;
  const P = new THREE.Matrix4().fromArray(view.projectionMatrix);
  P.elements[0] *= 2; // metade da largura com a mesma altura: campo horizontal pela metade
  const pose3 = new THREE.Matrix4().fromArray(pose.transform.matrix);
  renderer.xr.enabled = false;
  const autoClear = renderer.autoClear;
  renderer.autoClear = false;
  renderer.setRenderTarget(alvo);
  renderer.clear();
  for (let e = 0; e < 2; e++) {
    alvo.viewport.set((e * W) / 2, 0, W / 2, H);
    alvo.scissor.set((e * W) / 2, 0, W / 2, H);
    alvo.scissorTest = true;
    renderer.setRenderTarget(alvo);
    if (temCamera) {
      const mapa = (cenaFundo.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.map!;
      mapa.offset.set(0.25, 0);
      mapa.repeat.set(0.5, 1);
      renderer.render(cenaFundo, camFundo);
    }
    renderer.clearDepth();
    olho.matrixWorld.copy(pose3).multiply(new THREE.Matrix4().makeTranslation((e === 0 ? -1 : 1) * IPD / 2, 0, 0));
    olho.matrixWorldInverse.copy(olho.matrixWorld).invert();
    olho.projectionMatrix.copy(P);
    olho.projectionMatrixInverse.copy(P).invert();
    olho.matrixAutoUpdate = false;
    olho.matrixWorldAutoUpdate = false;
    renderer.render(cena, olho);
  }
  alvo.viewport.set(0, 0, W, H);
  alvo.scissor.set(0, 0, W, H);
  alvo.scissorTest = false;
  renderer.setRenderTarget(alvo);
  renderer.autoClear = autoClear;
  renderer.xr.enabled = true;
}

/** Pontos da mão sobre a tela (mono: a imagem da câmera ocupa a tela inteira, alinhada). */
function desenharPontos(canvas: HTMLCanvasElement | null, maos: { x: number; y: number }[][], estereo: boolean) {
  if (!canvas) return;
  if (canvas.width !== innerWidth || canvas.height !== innerHeight) {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
  }
  const g = canvas.getContext("2d")!;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = "#facc15";
  const metades = estereo ? [0, 1] : [null];
  for (const metade of metades) {
    for (const mao of maos) {
      for (const p of mao) {
        // estéreo: cada metade mostra o recorte central (x de 0,25 a 0,75) da imagem
        const x = metade === null ? p.x * canvas.width : (metade * canvas.width) / 2 + ((p.x - 0.25) / 0.5) * (canvas.width / 2);
        g.beginPath();
        g.arc(x, p.y * canvas.height, 5, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}
