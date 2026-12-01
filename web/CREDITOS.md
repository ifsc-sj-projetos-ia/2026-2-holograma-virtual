# Créditos e licenças de terceiros (app web)

## Modelos 3D — Kenney (CC0 1.0, domínio público)

Baixados dos *Starter Kits* oficiais do Kenney no GitHub, cujos READMEs declaram os modelos como **CC0 licensed**. Não exigem atribuição; creditamos mesmo assim.

| Arquivo no app | Origem | Modificações |
|---|---|---|
| `public/modelos/moeda/moeda.glb` + `Textures/colormap.png` | [KenneyNL/Starter-Kit-3D-Platformer](https://github.com/KenneyNL/Starter-Kit-3D-Platformer) — `models/coin.glb` | renomeado |
| `public/modelos/trofeu/trofeu.glb` + `Textures/colormap.png` | [KenneyNL/Starter-Kit-Basic-Scene](https://github.com/KenneyNL/Starter-Kit-Basic-Scene) — *Mini Arena* `trophy.glb` | renomeado |
| `public/modelos/caminhao/caminhao.glb` + `Textures/colormap.png` | [KenneyNL/Starter-Kit-Racing](https://github.com/KenneyNL/Starter-Kit-Racing) — `models/vehicle-truck-red.glb` | renomeado |

Kenney: <https://kenney.nl> · CC0: <https://creativecommons.org/publicdomain/zero/1.0/>

## Detecção das mãos — Google MediaPipe (Apache-2.0)

- `public/mediapipe/hand_landmarker.task` — modelo *Hand Landmarker* (float16), <https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker>.
- `public/mediapipe/wasm/` — runtime de `@mediapipe/tasks-vision`, copiado do pacote npm no `postinstall`.

## Bibliotecas

Next.js, React (MIT), three.js (MIT), React Three Fiber e drei (MIT), MediaPipe Tasks Vision (Apache-2.0). Versões exatas em `package.json`.
