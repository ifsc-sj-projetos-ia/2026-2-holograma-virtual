import Link from "next/link";

import { LISTA_CENARIOS } from "@/lib/catalogo";
import styles from "./page.module.css";

const MODOS = [
  { href: "/ar", numero: "01", titulo: "Celular", texto: "Realidade aumentada ou virtual, com ou sem Cardboard" },
  { href: "/pc", numero: "02", titulo: "Computador", texto: "Webcam e uma sala virtual" },
];

export default function Inicio() {
  return (
    <main className={styles.raiz}>
      <div className={styles.chao} aria-hidden />

      <header className={styles.topo}>
        <span className={styles.marca}>&lt;H/V&gt;</span>
        <nav className={styles.links}>
          <Link href="/coleta">coleta</Link>
          <Link href="/ar/diagnostico">diagnóstico</Link>
        </nav>
      </header>

      <section className={styles.hero}>
        <p className={styles.kicker}>&lt; ICD · IFSC · 2026 &gt;</p>
        <h1>Holograma Virtual</h1>
        <p className={styles.lead}>Objetos 3D que você segura com as próprias mãos.</p>
      </section>

      <nav className={styles.modos} aria-label="Modos">
        {MODOS.map((m) => (
          <Link key={m.href} href={m.href} className={styles.modo}>
            <span className={styles.numero}>{m.numero}</span>
            <span className={styles.titulo}>{m.titulo}</span>
            <span className={styles.texto}>{m.texto}</span>
            <span className={styles.seta} aria-hidden>→</span>
          </Link>
        ))}
      </nav>

      <section className={styles.cenarios} aria-labelledby="t-cenarios">
        <h2 id="t-cenarios">cenários</h2>
        {/* No celular (toque) os cenários abrem o modo Celular; com mouse, o Computador. */}
        <ul className={styles.toque}>
          {LISTA_CENARIOS.map((c) => (
            <li key={c.id}><Link href={`/ar?cenario=${c.id}`}>{c.nome}</Link></li>
          ))}
        </ul>
        <ul className={styles.mouse}>
          {LISTA_CENARIOS.map((c) => (
            <li key={c.id}><Link href={`/pc?cenario=${c.id}`}>{c.nome}</Link></li>
          ))}
        </ul>
      </section>

      <p className={styles.gestos}>
        o laser da mão mira (apontando, gruda no objeto mais próximo) · pinça ou punho segura, até de longe · girar o pulso gira ·
        abrir a mão arremessa · mirar 1 s (ou apontar) mostra informações · duas mãos afastando abrem peças e mudam o tamanho
      </p>

      <footer className={styles.rodape}>
        Projeto de Introdução à Ciência de Dados · ADS · IFSC São José. A câmera é processada no próprio aparelho.
      </footer>
    </main>
  );
}
