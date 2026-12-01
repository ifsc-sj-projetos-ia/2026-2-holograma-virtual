import Link from "next/link";

import styles from "./page.module.css";

const MODOS = [
  {
    href: "/cardboard",
    titulo: "📱 Cardboard",
    texto: "Realidade aumentada no celular: câmera traseira, tela dividida e giroscópio.",
    dica: "Android + Chrome · precisa de HTTPS",
  },
  {
    href: "/pc",
    titulo: "🖥️ PC",
    texto: "Webcam do computador e uma sala virtual escura. Ótimo para testar e apresentar.",
    dica: "qualquer navegador moderno",
  },
  {
    href: "/coleta",
    titulo: "🧪 Coleta de gestos",
    texto: "Grave seus gestos (só as coordenadas da mão) para avaliar o modelo com dados reais.",
    dica: "gera um CSV, nada é enviado",
  },
];

export default function Inicio() {
  return (
    <main className={styles.raiz}>
      <header>
        <h1>Holograma Virtual</h1>
        <p>Segure, gire, arremesse e redimensione objetos 3D com as próprias mãos.</p>
      </header>
      <nav className={styles.cartoes}>
        {MODOS.map((m) => (
          <Link key={m.href} href={m.href} className={styles.cartao}>
            <h2>{m.titulo}</h2>
            <p>{m.texto}</p>
            <span>{m.dica}</span>
          </Link>
        ))}
      </nav>
      <section className={styles.gestos} aria-label="Gestos">
        <h2>Gestos</h2>
        <ul>
          <li><b>✊ punho</b> ou <b>🤏 pinça</b> perto de um objeto: segura</li>
          <li><b>girar o pulso</b> segurando: gira</li>
          <li><b>abrir a mão</b> em movimento: arremessa</li>
          <li><b>🤏 com as duas mãos</b> e afastar/aproximar: redimensiona</li>
          <li><b>☝️ apontar</b> parado por 2 s: reinicia a cena</li>
        </ul>
      </section>
      <footer className={styles.rodape}>
        Projeto da disciplina ICD · ADS · IFSC São José · 2026-2. As imagens da câmera são processadas no próprio
        aparelho e nunca são enviadas.
      </footer>
    </main>
  );
}
