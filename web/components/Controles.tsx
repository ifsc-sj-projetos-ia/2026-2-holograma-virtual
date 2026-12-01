"use client";

import { CORES_GESTO, NOMES_GESTO } from "./cena/constantes";
import type { useRastreador } from "./useRastreador";
import type { Zoom } from "./useCamera";
import styles from "./Controles.module.css";

export function SeletorCamera({ cameras, cameraId, onChange, rotulo = "Câmera" }: {
  cameras: MediaDeviceInfo[];
  cameraId: string;
  onChange: (id: string) => void;
  rotulo?: string;
}) {
  return (
    <label className={styles.campo}>
      {rotulo}
      <select value={cameraId} onChange={(e) => onChange(e.target.value)}>
        <option value="">padrão do sistema</option>
        {cameras.map((c, i) => (
          <option key={c.deviceId || i} value={c.deviceId}>
            {c.label || `Câmera ${i + 1}`}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ControleZoom({ zoom, onChange }: { zoom: Zoom | null; onChange: (v: number) => void }) {
  if (!zoom) return null;
  return (
    <label className={styles.campo} title={zoom.tipo === "nativo" ? "zoom da própria câmera" : "zoom digital (recorte da imagem)"}>
      Zoom {zoom.valor.toFixed(1)}x {zoom.tipo === "digital" ? "(digital)" : ""}
      <input
        type="range"
        min={zoom.min}
        max={zoom.max}
        step={zoom.passo}
        value={zoom.valor}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

/** Desempenho + opções de rastreamento + gestos das mãos visíveis. */
export function PainelRastreamento({ r, compacto = false }: { r: ReturnType<typeof useRastreador>; compacto?: boolean }) {
  const { hud } = r;
  if (!hud) return null;
  return (
    <div className={styles.grupo}>
      <div>
        <b>{hud.fps.toFixed(0)} fps</b> · {hud.hzDeteccao.toFixed(0)} detecções/s · atraso {hud.msAtraso.toFixed(0)} ms
      </div>
      {!compacto && (
        <div className={styles.linha}>
          <button
            disabled={r.trocando}
            title="direto: mão exatamente onde foi detectada (menor atraso) · fluido: cena a 60 FPS com predição"
            onClick={() => r.reconfigurar(r.delegate, r.modo === "principal" ? "worker" : "principal")}
          >
            rastreamento: {r.modo === "principal" ? "direto" : "fluido"}
          </button>
          <button disabled={r.trocando} onClick={() => r.reconfigurar(r.delegate === "GPU" ? "CPU" : "GPU", r.modo)}>
            {r.trocando ? "trocando…" : r.delegate}
          </button>
          <button title="filtro One Euro: menos tremor, um pouco mais de atraso" onClick={() => r.setSuavizar(!r.suavizar)}>
            suavização: {r.suavizar ? "ligada" : "desligada"}
          </button>
          {r.temMlp && (
            <button title="compare o modelo treinado com o baseline por regras" onClick={() => r.setUsarMlp(!r.usarMlp)}>
              gestos: {r.classificador.fonte === "mlp" ? "MLP" : "regras"}
            </button>
          )}
        </div>
      )}
      {hud.maos.length === 0 && <div>Mostre as mãos para a câmera 👋</div>}
      {hud.maos.map((m) => (
        <div key={m.id} style={{ color: CORES_GESTO[m.gesto] }}>
          {m.id === "Left" ? "mão esq." : m.id === "Right" ? "mão dir." : m.id}: {NOMES_GESTO[m.gesto]}
          {r.classificador.fonte === "mlp" ? ` ${(m.confianca * 100).toFixed(0)}%` : ""}
          {m.segurando ? ` · segurando ${m.segurando}` : ""}
        </div>
      ))}
      {hud.escalando && <div>↔ redimensionando {hud.escalando}</div>}
      {hud.progressoReinicio > 0 && <div>reiniciando… {(hud.progressoReinicio * 100).toFixed(0)}%</div>}
    </div>
  );
}
