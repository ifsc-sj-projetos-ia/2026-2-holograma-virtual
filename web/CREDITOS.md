# Créditos e licenças de terceiros (app web)

## Modelos 3D — Kenney (CC0 1.0, domínio público)

Baixados dos *Starter Kits* oficiais do Kenney no GitHub, cujos READMEs declaram os modelos como **CC0 licensed**. Não exigem atribuição; creditamos mesmo assim.

| Arquivo no app | Origem | Modificações |
|---|---|---|
| `public/modelos/moeda/moeda.glb` + `Textures/colormap.png` | [KenneyNL/Starter-Kit-3D-Platformer](https://github.com/KenneyNL/Starter-Kit-3D-Platformer) — `models/coin.glb` | renomeado |
| `public/modelos/trofeu/trofeu.glb` + `Textures/colormap.png` | [KenneyNL/Starter-Kit-Basic-Scene](https://github.com/KenneyNL/Starter-Kit-Basic-Scene) — *Mini Arena* `trophy.glb` | renomeado |
| `public/modelos/caminhao/caminhao.glb` + `Textures/colormap.png` | [KenneyNL/Starter-Kit-Racing](https://github.com/KenneyNL/Starter-Kit-Racing) — `models/vehicle-truck-red.glb` | renomeado |

| `public/modelos/pomar/*.glb` (maçã, banana, pera, laranja, melancia, uva, morango, limão, abacaxi) + `Textures/colormap.png` | Kenney *Food Kit* 2.0 (<https://kenney.nl/assets/food-kit>), obtido de uma cópia que inclui o `KENNEY_FOOD_LICENSE.txt` original (mantido na pasta) | sem modificações |
| `public/modelos/fazenda/animal-*.glb` (vaca, porco, cachorro, gato, leão, elefante, girafa, pinguim) + `Textures/colormap.png` | Kenney *Cube Pets* 2.0 (<https://kenney.nl/assets/cube-pets>), com o `KENNEY-CUBE-PETS-LICENSE.txt` original (mantido na pasta) | sem modificações |

Kenney: <https://kenney.nl> · CC0: <https://creativecommons.org/publicdomain/zero/1.0/>

## Texturas dos planetas — Solar System Scope (CC BY 4.0)

`public/texturas/planetas/*` — "Planet textures: Solar System Scope (INOVE), <https://www.solarsystemscope.com/textures/>, licença Creative Commons Attribution 4.0 International (<https://creativecommons.org/licenses/by/4.0/>)", baseadas em dados da NASA. **Modificação:** reduzidas de 2048 para 1024 px de largura (para o celular) e renomeadas sem o prefixo `2k_`.

## Fonte dos textos 3D — Geist (SIL Open Font License 1.1)

`public/fontes/Geist-Regular.ttf` — Geist, © Vercel, <https://vercel.com/font>, licença SIL OFL 1.1 (<https://openfontlicense.org>). Copiada sem modificações do pacote `next`. As fontes da interface (Geist Mono e Inter, também OFL) são servidas pelo `next/font`.

## Redutor de engrenagens (Oficina)

Modelado no próprio código (`components/cena/Montagem.tsx` e `lib/montagens.ts`), sem arquivos de terceiros.

## Detecção das mãos — Google MediaPipe (Apache-2.0)

- `public/mediapipe/hand_landmarker.task` — modelo *Hand Landmarker* (float16), <https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker>.
- `public/mediapipe/wasm/` — runtime de `@mediapipe/tasks-vision`, copiado do pacote npm no `postinstall`.

## Bibliotecas

Next.js, React (MIT), three.js (MIT), React Three Fiber e drei (MIT), MediaPipe Tasks Vision (Apache-2.0). Versões exatas em `package.json`.
