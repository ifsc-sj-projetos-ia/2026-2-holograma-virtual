# Holograma Virtual: app web

Next.js (App Router) + TypeScript + React Three Fiber + MediaPipe Tasks Vision.

```bash
npm install      # instala e copia o runtime WASM do MediaPipe para public/mediapipe/wasm
npm run dev      # http://localhost:3000/pc
npm test         # Vitest
npm run dev:https   # HTTPS local (para abrir no celular pela rede)
```

| Pasta | Conteúdo |
|---|---|
| `app/` | rotas: `/` (início), `/pc` (modo PC) |
| `components/` | `CenaPC` (cena 3D, câmera, painel) |
| `lib/` | lógica pura e testada: normalização, regras, MLP, filtro de gestos, mapeamento mão→3D, interação, física |
| `public/mediapipe/` | modelo `hand_landmarker.task` (Apache-2.0, Google) e runtime WASM |
| `public/modelo_gestos.json` | MLP exportado por `python -m holograma.treino` |
