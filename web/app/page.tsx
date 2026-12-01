import Link from "next/link";

export default function Inicio() {
  return (
    <main style={{ padding: 32, display: "grid", gap: 16, maxWidth: 640, margin: "0 auto" }}>
      <h1>Holograma Virtual</h1>
      <p>Segure, gire, arremesse e redimensione objetos 3D com as mãos.</p>
      <ul style={{ display: "grid", gap: 8, listStyle: "none" }}>
        <li>
          <Link href="/pc" style={{ textDecoration: "underline" }}>🖥️ Modo PC (webcam)</Link>
        </li>
        <li style={{ opacity: 0.6 }}>📱 Modo Cardboard (em construção)</li>
      </ul>
    </main>
  );
}
