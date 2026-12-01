import Link from "next/link";

import { LISTA_CENARIOS, NOMES_PUBLICO, type Publico } from "@/lib/catalogo";
import styles from "./page.module.css";

const MODOS = [
  {
    href: "/cardboard",
    icone: "🥽",
    titulo: "Cardboard",
    texto: "Celular no óculos: câmera traseira, tela dividida e giroscópio.",
    dica: "Android · Chrome",
  },
  {
    href: "/pc",
    icone: "🖥️",
    titulo: "PC",
    texto: "Webcam e sala virtual. Ótimo para testar e apresentar.",
    dica: "qualquer navegador",
  },
  {
    href: "/ar",
    icone: "🧭",
    titulo: "AR 6DoF",
    texto: "Objetos presos ao mundo real: caminhe até eles. Com ou sem Cardboard.",
    dica: "Android · Chrome · ARCore · novo",
  },
  {
    href: "/coleta",
    icone: "🧪",
    titulo: "Coleta",
    texto: "Grave gestos (só coordenadas) para avaliar o modelo.",
    dica: "gera um CSV local",
  },
];

// só os públicos com algum cenário pronto
const PUBLICOS = (["criancas", "engenharia", "livre"] as Publico[]).filter((p) => LISTA_CENARIOS.some((c) => c.publico === p));

const GESTOS = [
  ["✊ ou 🤏", "perto de um objeto: segura"],
  ["girar o pulso", "segurando: gira"],
  ["abrir a mão", "em movimento: arremessa"],
  ["🤏 + 🤏", "afastar as mãos: redimensiona"],
  ["☝️ parado 2 s", "reinicia a cena"],
];

export default function Inicio() {
  return (
    <main className={styles.raiz}>
      <header className={styles.topo}>
        <h1>Holograma Virtual</h1>
        <p>Segure, gire e arremesse objetos 3D com as próprias mãos.</p>
      </header>

      <section aria-labelledby="t-modos">
        <h2 id="t-modos" className={styles.secao}>Modos</h2>
        <nav className={styles.modos}>
          {MODOS.map((m) => (
            <Link key={m.href} href={m.href} className={styles.modo}>
              <span className={styles.icone} aria-hidden>{m.icone}</span>
              <span className={styles.textoModo}>
                <b>{m.titulo}</b>
                <span>{m.texto}</span>
                <small>{m.dica}</small>
              </span>
            </Link>
          ))}
        </nav>
      </section>

      <section aria-labelledby="t-cenarios">
        <h2 id="t-cenarios" className={styles.secao}>Cenários</h2>
        {PUBLICOS.map((p) => (
          <div key={p} className={styles.grupo}>
            <h3>{NOMES_PUBLICO[p]}</h3>
            <ul className={styles.cenarios}>
              {LISTA_CENARIOS.filter((c) => c.publico === p).map((c) => (
                <li key={c.id} className={styles.cenario}>
                  <span className={styles.icone} aria-hidden>{c.emoji}</span>
                  <span className={styles.textoModo}>
                    <b>{c.nome}</b>
                    <span>{c.descricao}</span>
                  </span>
                  <span className={styles.abrir}>
                    <Link href={`/ar?cenario=${c.id}`} aria-label={`${c.nome} em AR`}>🧭</Link>
                    <Link href={`/cardboard?cenario=${c.id}`} aria-label={`${c.nome} no Cardboard`}>🥽</Link>
                    <Link href={`/pc?cenario=${c.id}`} aria-label={`${c.nome} no PC`}>🖥️</Link>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <details className={styles.gestos}>
        <summary>Gestos</summary>
        <dl>
          {GESTOS.map(([g, efeito]) => (
            <div key={g}>
              <dt>{g}</dt>
              <dd>{efeito}</dd>
            </div>
          ))}
        </dl>
      </details>

      <footer className={styles.rodape}>
        Projeto da disciplina ICD · ADS · IFSC São José · 2026-2. A câmera é processada no próprio aparelho e nada é
        enviado.
      </footer>
    </main>
  );
}
