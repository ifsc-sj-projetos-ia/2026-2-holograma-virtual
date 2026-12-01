"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Grid } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";

import { carregarClassificadorMLP, classificadorRegra, type Classificador } from "@/lib/classificador";
import { FiltroGesto } from "@/lib/estabilidade";
import { LIMITES_PADRAO } from "@/lib/fisica";
import { Interacao, objetosIniciais, type FormaObjeto, type MaoEntrada } from "@/lib/interacao";
import {
  anguloMao, centroPegada, centroPinca, MAPEAMENTO_PC, pontoParaMundo, profundidade, sinalProfundidade,
  type ConfigMapeamento, type ModoProfundidade,
} from "@/lib/mapeamento";
import { SuavizadorV3 } from "@/lib/suavizacao";
import { extrapolar, fatorPredicao, SeguidorSuave } from "@/lib/predicao";
import { abrirCamera, lerCameraSalva, listarCameras, salvarCamera } from "@/lib/rastreador";
import { RastreadorAssincrono, type ModoRastreamento, type ResultadoDeteccao } from "@/lib/rastreadorAssincrono";
import type { Gesto, PontoMao, V3 } from "@/lib/tipos";
import styles from "./CenaPC.module.css";

const CORES_GESTO: Record<Gesto, string> = {
  ABERTA: "#7dd3fc",
  PUNHO: "#f97316",
  PINCA: "#facc15",
  APONTAR: "#a78bfa",
  OUTRO: "#94a3b8",
};

const LIGACOES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

const OBJETOS = objetosIniciais().map((o) => ({ id: o.id, forma: o.forma, cor: o.cor }));

interface MaoVisivel {
  id: string;
  pontos: V3[];
  pega: V3;            // ponto de pegada no mundo (palma ou pinça)
  gesto: Gesto;
  confianca: number;
  segurando: string | null;
  alvo: string | null; // objeto livre ao alcance (é destacado na cena)
  // leitura anterior da mesma mão, para a predição entre detecções
  t: number;
  tAnterior: number | null;
  pontosAnteriores: V3[] | null;
  pegaAnterior: V3 | null;
}

/** Estado mutável da simulação. Fica num ref e só é alterado dentro de useFrame ou de eventos. */
interface Estado {
  interacao: Interacao;
  maos: MaoVisivel[];
  filtros: Map<string, FiltroGesto>;
  suavizadores: Map<string, SuavizadorV3>;
  cfg: ConfigMapeamento;
  /** "principal" = direto (padrão, como na 1ª versão); "worker" = fluido com predição. */
  modo: ModoRastreamento;
  /** Suavização One Euro da posição das mãos (desligada por padrão). */
  suavizar: boolean;
  /** Posição exibida do ponto de pegada de cada mão, calculada em MaoVisual. */
  pegaExibida: Map<string, V3>;
  ultimoVideo: number;
  quadros: number[];
}

function novoEstado(): Estado {
  return {
    interacao: new Interacao(LIMITES_PADRAO),
    maos: [],
    filtros: new Map(),
    suavizadores: new Map(),
    cfg: { ...MAPEAMENTO_PC },
    modo: "principal",
    suavizar: false,
    pegaExibida: new Map(),
    ultimoVideo: -1,
    quadros: [],
  };
}

interface Hud {
  fps: number;
  msDeteccao: number;
  hzDeteccao: number;
  msAtraso: number;
  maos: { id: string; gesto: Gesto; confianca: number; segurando: string | null }[];
  escalando: string | null;
  progressoReinicio: number;
}

/**
 * Processa uma detecção (vinda do worker): classifica os gestos, converte para o mundo 3D
 * e atualiza a interação. Roda no ritmo da detecção, não no da renderização.
 */
function processarDeteccao(estado: Estado, r: ResultadoDeteccao, classificador: Classificador) {
  const t = r.t / 1000;
  const cfg = estado.cfg;
  const { largura, altura } = r;
  const aspecto = largura / altura;
  const usados = new Set<string>();
  const entradas: MaoEntrada[] = [];
  const visiveis: MaoVisivel[] = [];

  r.maos.forEach(({ lado, pontos: pts }, i) => {
    let id = lado;
    if (usados.has(id)) id = `${id}${i}`;
    usados.add(id);

    const bruto = classificador.classificar(pts, largura, altura);
    // Direto: 3 de 5 leituras (como na 1ª versão). Fluido (detecção mais espaçada): 2 de 3.
    const filtro = estado.filtros.get(id) ?? (estado.modo === "principal" ? new FiltroGesto(5, 3) : new FiltroGesto(3, 2));
    estado.filtros.set(id, filtro);
    const gesto = filtro.atualizar(bruto.gesto);

    // Ponto de referência estável (centro da palma), suavizado contra tremores.
    // A mão inteira é deslocada junto, para o esqueleto e o ponto de pegada não se separarem.
    const z = profundidade(pts, aspecto, cfg);
    const centroBruto = pontoParaMundo(centroPegada(pts), z, cfg);
    let desloc: V3 = [0, 0, 0];
    if (estado.suavizar) {
      const suav = estado.suavizadores.get(id) ?? new SuavizadorV3();
      estado.suavizadores.set(id, suav);
      const centro = suav.filtrar(centroBruto, t);
      desloc = [centro[0] - centroBruto[0], centro[1] - centroBruto[1], centro[2] - centroBruto[2]];
    }
    const mundo = (p: PontoMao, dz = 0): V3 => {
      const w = pontoParaMundo(p, z + dz, cfg);
      return [w[0] + desloc[0], w[1] + desloc[1], w[2] + desloc[2]];
    };

    const pega = mundo(gesto === "PINCA" ? centroPinca(pts) : centroPegada(pts));
    entradas.push({ id, gesto, pos: pega, angulo: anguloMao(pts, aspecto, cfg.espelhar) });
    const anterior = estado.maos.find((m) => m.id === id);
    visiveis.push({
      id,
      gesto,
      confianca: bruto.confianca,
      segurando: null,
      alvo: null,
      pega,
      t: r.t,
      tAnterior: anterior?.t ?? null,
      pontosAnteriores: anterior?.pontos ?? null,
      pegaAnterior: anterior?.pega ?? null,
      // o z relativo de cada ponto (dedos à frente ou atrás do pulso) segue o mesmo sentido da profundidade
      pontos: pts.map((p) => mundo(p, -sinalProfundidade(cfg) * (p.z ?? 0) * 3)),
    });
  });
  for (const id of [...estado.filtros.keys()]) if (!usados.has(id)) estado.filtros.delete(id);
  for (const id of [...estado.suavizadores.keys()]) if (!usados.has(id)) estado.suavizadores.delete(id);

  estado.interacao.atualizar(t, 0, entradas, false);
  for (const m of visiveis) {
    m.segurando = estado.interacao.segurando(m.id);
    m.alvo = m.segurando ? null : estado.interacao.alvoAlcancavel(m.pega)?.id ?? null;
  }
  estado.maos = visiveis;
}

/** A cada quadro de renderização: envia o quadro novo da câmera ao detector (se livre) e avança a física. */
function Logica({ video, rastreador, estadoRef }: {
  video: HTMLVideoElement;
  rastreador: RastreadorAssincrono;
  estadoRef: RefObject<Estado>;
}) {
  useFrame((_, delta) => {
    const estado = estadoRef.current;
    estado.quadros.push(performance.now());
    if (estado.quadros.length > 30) estado.quadros.shift();
    if (video.currentTime !== estado.ultimoVideo && rastreador.enviar(video)) {
      estado.ultimoVideo = video.currentTime;
    }
    estado.interacao.simular(Math.min(delta, 0.05));
  });
  return null;
}

function Geometria({ forma }: { forma: FormaObjeto }) {
  switch (forma) {
    case "cubo": return <boxGeometry args={[0.55, 0.55, 0.55]} />;
    case "esfera": return <sphereGeometry args={[0.35, 32, 32]} />;
    case "cilindro": return <cylinderGeometry args={[0.28, 0.28, 0.6, 32]} />;
    case "cone": return <coneGeometry args={[0.32, 0.6, 32]} />;
    case "toro": return <torusGeometry args={[0.26, 0.11, 24, 48]} />;
  }
}

function ObjetoVisual({ id, forma, cor, estadoRef }: {
  id: string; forma: FormaObjeto; cor: string; estadoRef: RefObject<Estado>;
}) {
  const malha = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(() => {
    const estado = estadoRef.current;
    const o = estado.interacao.objeto(id);
    if (!o || !malha.current) return;
    // Segurado, o objeto só muda a cada detecção: anda junto com a posição exibida da mão
    // que o segura (a mesma translação contínua aplicada ao desenho da mão).
    const mao = estado.maos.find((m) => m.segurando === id);
    const exibida = mao && estado.pegaExibida.get(mao.id);
    if (mao && exibida) {
      malha.current.position.set(
        o.pos[0] + exibida[0] - mao.pega[0],
        o.pos[1] + exibida[1] - mao.pega[1],
        o.pos[2] + exibida[2] - mao.pega[2],
      );
    } else {
      malha.current.position.set(...o.pos);
    }
    malha.current.rotation.set(forma === "toro" ? 0.4 : 0.25, o.rot * 0.3, o.rot);
    malha.current.scale.setScalar(o.escala);
    // Brilho: segurado > ao alcance de uma mão > normal.
    const alcancavel = estado.maos.some((m) => m.alvo === id);
    if (material.current) {
      material.current.emissiveIntensity = o.seguradoPor ? 0.6 : alcancavel ? 0.45 : 0.08;
      // Segurado fica semitransparente: a mão continua visível "dentro" do objeto.
      material.current.opacity = o.seguradoPor ? 0.45 : 1;
      material.current.depthWrite = !o.seguradoPor;
    }
  });
  return (
    <mesh ref={malha} castShadow>
      <Geometria forma={forma} />
      <meshStandardMaterial ref={material} color={cor} emissive={cor} roughness={0.35} metalness={0.1} transparent />
    </mesh>
  );
}

const CIMA = new THREE.Vector3(0, 1, 0);
const RAIO_OSSO = 0.04;
const PONTAS = new Set([4, 8, 12, 16, 20]);

/** Posiciona um cilindro de altura 1 entre os pontos a e b. */
function ligarCilindro(m: THREE.Object3D, a: V3, b: V3, raio: number, aux: THREE.Vector3) {
  aux.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const comp = aux.length();
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  if (comp > 1e-6) m.quaternion.setFromUnitVectors(CIMA, aux.divideScalar(comp));
  m.scale.set(raio, Math.max(comp, 1e-3), raio);
}

/**
 * Mão "holográfica" de alto contraste: ossos como tubos e articulações em destaque,
 * coloridos pelo gesto e sem sombreamento (sempre bem visíveis no cenário escuro).
 * Pistas de profundidade: uma "sombra" circular no chão e uma linha vertical até ela.
 */
function MaoVisual({ indice, estadoRef }: { indice: number; estadoRef: RefObject<Estado> }) {
  const grupo = useRef<THREE.Group>(null);
  const ossos = useRef<(THREE.Mesh | null)[]>([]);
  const juntas = useRef<(THREE.Mesh | null)[]>([]);
  const sombra = useRef<THREE.Mesh>(null);
  const prumo = useRef<THREE.Mesh>(null);
  const matSombra = useRef<THREE.MeshBasicMaterial>(null);
  const aux = useMemo(() => new THREE.Vector3(), []);
  // A detecção chega a ~15–20 Hz; a tela desenha a 60 FPS. Para a mão andar sem travar:
  // 1. prevê só o DESLOCAMENTO da mão inteira (ponto de pegada) para o instante atual —
  //    extrapolar cada dedo separadamente amplificava o ruído;
  // 2. a posição exibida SEGUE esse alvo continuamente (sem saltos a cada detecção);
  // 3. os 21 pontos são a última leitura transladada para a posição exibida.
  const exRef = useRef({
    pontos: Array.from({ length: 21 }, () => [0, 0, 0] as V3),
    alvo: [0, 0, 0] as V3,
    seguidor: new SeguidorSuave(30),
    id: "",
  });

  useFrame((_, delta) => {
    const ex = exRef.current;
    const estado = estadoRef.current;
    const m = estado.maos[indice];
    if (!grupo.current) return;
    grupo.current.visible = !!m;
    if (!m) {
      ex.seguidor.reiniciar();
      return;
    }
    if (ex.id !== m.id) {
      ex.seguidor.reiniciar();
      ex.id = m.id;
    }
    let pega: V3;
    if (estado.modo === "principal") {
      // Direto: desenha exatamente onde a mão foi detectada neste quadro.
      ex.seguidor.reiniciar();
      pega = m.pega;
    } else {
      const f = fatorPredicao(performance.now(), m.t, m.tAnterior);
      extrapolar(m.pega, m.pegaAnterior, f, ex.alvo);
      pega = ex.seguidor.seguir(ex.alvo, delta);
    }
    estado.pegaExibida.set(m.id, pega);
    const dx = pega[0] - m.pega[0];
    const dy = pega[1] - m.pega[1];
    const dz = pega[2] - m.pega[2];
    m.pontos.forEach((p, i) => {
      ex.pontos[i][0] = p[0] + dx;
      ex.pontos[i][1] = p[1] + dy;
      ex.pontos[i][2] = p[2] + dz;
    });
    const v = aux;
    LIGACOES.forEach(([a, b], k) => {
      const osso = ossos.current[k];
      if (osso) ligarCilindro(osso, ex.pontos[a], ex.pontos[b], RAIO_OSSO, v);
    });
    ex.pontos.forEach((p, i) => juntas.current[i]?.position.set(...p));
    const chao = LIMITES_PADRAO.chao;
    sombra.current?.position.set(pega[0], chao + 0.015, pega[2]);
    if (prumo.current) ligarCilindro(prumo.current, pega, [pega[0], chao, pega[2]], 0.008, v);
    const cor = CORES_GESTO[m.gesto];
    for (const osso of ossos.current) (osso?.material as THREE.MeshBasicMaterial | undefined)?.color.set(cor);
    juntas.current.forEach((j, i) => {
      if (j && !PONTAS.has(i)) (j.material as THREE.MeshBasicMaterial).color.set(cor);
    });
    matSombra.current?.color.set(cor);
  });

  return (
    <group ref={grupo} visible={false}>
      {LIGACOES.map((_, k) => (
        <mesh key={`o${k}`} ref={(el) => { ossos.current[k] = el; }}>
          <cylinderGeometry args={[1, 1, 1, 10]} />
          <meshBasicMaterial color="#7dd3fc" />
        </mesh>
      ))}
      {Array.from({ length: 21 }, (_, i) => (
        <mesh key={`j${i}`} ref={(el) => { juntas.current[i] = el; }}>
          <sphereGeometry args={[PONTAS.has(i) ? 0.05 : 0.045, 14, 14]} />
          <meshBasicMaterial color={PONTAS.has(i) ? "#ffffff" : "#7dd3fc"} />
        </mesh>
      ))}
      <mesh ref={sombra} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.12, 0.2, 32]} />
        <meshBasicMaterial ref={matSombra} color="#7dd3fc" transparent opacity={0.85} />
      </mesh>
      <mesh ref={prumo}>
        <cylinderGeometry args={[1, 1, 1, 6]} />
        <meshBasicMaterial color="#e2e8f0" transparent opacity={0.35} />
      </mesh>
    </group>
  );
}

export default function CenaPC() {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [rastreador, setRastreador] = useState<RastreadorAssincrono | null>(null);
  const [mlp, setMlp] = useState<Classificador | null>(null);
  const [usarMlp, setUsarMlp] = useState(true);
  const [trocandoDelegate, setTrocandoDelegate] = useState(false);
  const [modoRast, setModoRast] = useState<ModoRastreamento>("principal");
  const [suavizar, setSuavizar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [iniciado, setIniciado] = useState(false);
  const [mostrarCamera, setMostrarCamera] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [modoZ, setModoZ] = useState<ModoProfundidade>(MAPEAMENTO_PC.profundidade);
  // O componente só roda no navegador (ssr: false), então dá para ler o localStorage aqui.
  const [cameraId, setCameraId] = useState<string>(() => lerCameraSalva());
  const estadoRef = useRef<Estado>(novoEstado());
  const streamRef = useRef<MediaStream | null>(null);
  const rastreadorRef = useRef<RastreadorAssincrono | null>(null);

  const classificador = useMemo(() => (usarMlp && mlp ? mlp : classificadorRegra()), [usarMlp, mlp]);
  // As detecções chegam por callback (fora do React): ele lê o classificador atual por este ref.
  const classificadorRef = useRef(classificador);
  useEffect(() => {
    classificadorRef.current = classificador;
  }, [classificador]);

  useEffect(() => {
    carregarClassificadorMLP().then((c) => {
      if (c) setMlp(c);
    });
  }, []);

  // Lista as webcams (os nomes só aparecem depois que a permissão é dada) e
  // acompanha quando uma câmera é conectada ou desconectada.
  useEffect(() => {
    const listar = async () => setCameras(await listarCameras());
    listar();
    navigator.mediaDevices?.addEventListener("devicechange", listar);
    return () => {
      navigator.mediaDevices?.removeEventListener("devicechange", listar);
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      rastreadorRef.current?.encerrar();
    };
  }, []);

  async function ligarCamera(id: string) {
    if (!video) return;
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = await abrirCamera(video, true, id || undefined);
    const real = streamRef.current.getVideoTracks()[0]?.getSettings().deviceId ?? id;
    setCameraId(real);
    salvarCamera(real);
    estadoRef.current.ultimoVideo = -1;
    setCameras(await listarCameras());
  }

  async function trocarCamera(id: string) {
    setCameraId(id);
    if (!iniciado) {
      salvarCamera(id);
      return;
    }
    try {
      await ligarCamera(id);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  useEffect(() => {
    if (!iniciado) return;
    const id = setInterval(() => {
      const estado = estadoRef.current;
      const q = estado.quadros;
      const fps = q.length > 1 ? (1000 * (q.length - 1)) / (q[q.length - 1] - q[0]) : 0;
      setHud({
        fps,
        msDeteccao: rastreadorRef.current?.msDeteccao ?? 0,
        hzDeteccao: rastreadorRef.current?.hz ?? 0,
        msAtraso: rastreadorRef.current?.msAtraso ?? 0,
        maos: estado.maos.map((m) => ({ id: m.id, gesto: m.gesto, confianca: m.confianca, segurando: m.segurando })),
        escalando: estado.interacao.escalando?.objeto ?? null,
        progressoReinicio: estado.interacao.progressoReinicio,
      });
    }, 250);
    return () => clearInterval(id);
  }, [iniciado]);

  async function iniciar() {
    if (!video) return;
    setErro(null);
    try {
      const r = new RastreadorAssincrono((res) => processarDeteccao(estadoRef.current, res, classificadorRef.current));
      await Promise.all([r.iniciar("GPU", 2, "principal"), ligarCamera(cameraId)]);
      estadoRef.current.modo = r.modo;
      rastreadorRef.current = r;
      setRastreador(r);
      setIniciado(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  async function reiniciarRastreador(delegate: "GPU" | "CPU", modo: ModoRastreamento) {
    const r = rastreadorRef.current;
    if (!r) return;
    setTrocandoDelegate(true);
    try {
      await r.iniciar(delegate, 2, modo);
      const estado = estadoRef.current;
      estado.modo = r.modo;
      estado.filtros.clear(); // o filtro de gesto muda de tamanho entre os modos
      setModoRast(r.modo);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setTrocandoDelegate(false);
    }
  }

  return (
    <div className={styles.raiz}>
      <video ref={setVideo} className={mostrarCamera ? styles.preview : styles.videoOculto} muted playsInline />

      <Canvas shadows camera={{ position: [0, 0.7, 5.2], fov: 50 }} className={styles.canvas}>
        {/* Sala escura: a mão (cores fortes, sem sombreamento) se destaca por contraste. */}
        <color attach="background" args={["#0b1120"]} />
        <fog attach="fog" args={["#0b1120", 7, 18]} />
        <ambientLight intensity={0.55} />
        <directionalLight position={[3, 6, 4]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
        <Grid
          position={[0, LIMITES_PADRAO.chao, 0]}
          args={[20, 20]}
          cellColor="#1e3a5f"
          sectionColor="#38bdf8"
          sectionThickness={1.2}
          fadeDistance={16}
          infiniteGrid
        />
        <ContactShadows position={[0, LIMITES_PADRAO.chao + 0.01, 0]} opacity={0.7} scale={10} blur={2} color="#000000" />
        {OBJETOS.map((o) => <ObjetoVisual key={o.id} {...o} estadoRef={estadoRef} />)}
        <MaoVisual indice={0} estadoRef={estadoRef} />
        <MaoVisual indice={1} estadoRef={estadoRef} />
        {rastreador && video && <Logica video={video} rastreador={rastreador} estadoRef={estadoRef} />}
      </Canvas>

      {!iniciado && (
        <div className={styles.inicio}>
          <h1>Holograma Virtual · modo PC</h1>
          <p>
            Use as mãos na frente da webcam para <b>segurar</b> (✊ ou 🤏), <b>girar</b> (gire o pulso),{" "}
            <b>arremessar</b> (abra a mão em movimento) e <b>redimensionar</b> (🤏 com as duas mãos e afaste).
            ☝️ parado por 2 s reinicia a cena.
          </p>
          <p className={styles.privacidade}>
            🔒 A imagem da câmera é processada só neste computador e nunca é enviada ou salva.
          </p>
          <label className={styles.seletor}>
            Webcam:{" "}
            <select value={cameraId} onChange={(e) => trocarCamera(e.target.value)}>
              <option value="">padrão do sistema</option>
              {cameras.map((c, i) => (
                <option key={c.deviceId || i} value={c.deviceId}>
                  {c.label || `Câmera ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
          <button onClick={iniciar}>Iniciar câmera</button>
          {erro && <p className={styles.erro}>Não foi possível iniciar: {erro}</p>}
        </div>
      )}

      {iniciado && hud && (
        <div className={styles.hud}>
          <div>
            <b>{hud.fps.toFixed(0)} fps</b> · mãos: {hud.hzDeteccao.toFixed(0)} detecções/s,{" "}
            {hud.msDeteccao.toFixed(0)} ms ({rastreador?.modo === "worker" ? "worker" : "thread principal"}{" "}
            {rastreador?.delegate}) · atraso {(hud.msAtraso ?? 0).toFixed(0)} ms
          </div>
          <div>
            <button
              title="direto: mão exatamente onde foi detectada (menor atraso) · fluido: cena a 60 FPS com predição"
              disabled={trocandoDelegate}
              onClick={() => reiniciarRastreador(rastreador?.delegate ?? "GPU", modoRast === "principal" ? "worker" : "principal")}
            >
              rastreamento: {modoRast === "principal" ? "direto" : "fluido"}
            </button>
            <button
              disabled={trocandoDelegate}
              onClick={() => reiniciarRastreador(rastreador?.delegate === "GPU" ? "CPU" : "GPU", modoRast)}
            >
              {trocandoDelegate ? "trocando…" : `usar ${rastreador?.delegate === "GPU" ? "CPU" : "GPU"}`}
            </button>
            <button
              title="filtro One Euro: tira o tremor da mão parada, com um pouco de atraso"
              onClick={() => {
                estadoRef.current.suavizar = !suavizar;
                estadoRef.current.suavizadores.clear();
                setSuavizar(!suavizar);
              }}
            >
              suavização: {suavizar ? "ligada" : "desligada"}
            </button>
          </div>
          <div>
            Classificador: <b>{classificador.fonte === "mlp" ? "MLP treinado" : "regras (baseline)"}</b>
            {mlp && (
              <button onClick={() => setUsarMlp((v) => !v)}>
                usar {usarMlp ? "regras" : "MLP"}
              </button>
            )}
          </div>
            <label className={styles.seletor}>
            Webcam:{" "}
            <select value={cameraId} onChange={(e) => trocarCamera(e.target.value)}>
              <option value="">padrão do sistema</option>
              {cameras.map((c, i) => (
                <option key={c.deviceId || i} value={c.deviceId}>
                  {c.label || `Câmera ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
          {erro && <div className={styles.erro}>{erro}</div>}
          {hud.maos.length === 0 && <div>Mostre as mãos para a câmera 👋</div>}
          {hud.maos.map((m) => (
            <div key={m.id} style={{ color: CORES_GESTO[m.gesto] }}>
              {m.id}: {m.gesto} {classificador.fonte === "mlp" ? `${(m.confianca * 100).toFixed(0)}%` : ""}
              {m.segurando ? ` · segurando ${m.segurando}` : ""}
            </div>
          ))}
          {hud.escalando && <div>↔ redimensionando {hud.escalando}</div>}
          {hud.progressoReinicio > 0 && <div>reiniciando… {(hud.progressoReinicio * 100).toFixed(0)}%</div>}
          <div className={styles.botoes}>
            <button onClick={() => estadoRef.current.interacao.reiniciar()}>Reiniciar cena</button>
            <button onClick={() => setMostrarCamera((v) => !v)}>{mostrarCamera ? "Ocultar" : "Mostrar"} webcam</button>
            <button
              title="empurrar: aproximar a mão da câmera entra na cena · espelho: aproximar traz para perto de você"
              onClick={() => {
                const novo: ModoProfundidade = modoZ === "empurrar" ? "espelho" : "empurrar";
                estadoRef.current.cfg.profundidade = novo;
                setModoZ(novo);
              }}
            >
              profundidade: {modoZ}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
