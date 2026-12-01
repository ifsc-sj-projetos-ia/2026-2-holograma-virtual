"use client";

import { LISTA_CENARIOS, NOMES_PUBLICO, type IdCenario, type Publico } from "@/lib/catalogo";
import styles from "./Controles.module.css";

// só os públicos com algum cenário pronto
const PUBLICOS = (["criancas", "engenharia", "livre"] as Publico[]).filter((p) => LISTA_CENARIOS.some((c) => c.publico === p));

/** Lista de cenários agrupada por público (educação infantil, engenharia, livre). */
export default function SeletorCenario({ valor, onChange }: { valor: IdCenario; onChange: (id: IdCenario) => void }) {
  return (
    <label className={styles.campo}>
      Cenário
      <select value={valor} onChange={(e) => onChange(e.target.value as IdCenario)}>
        {PUBLICOS.map((p) => (
          <optgroup key={p} label={NOMES_PUBLICO[p]}>
            {LISTA_CENARIOS.filter((c) => c.publico === p).map((c) => (
              <option key={c.id} value={c.id}>{c.emoji} {c.nome}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
