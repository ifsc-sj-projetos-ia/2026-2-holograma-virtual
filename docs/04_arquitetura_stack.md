# 4. O que será construído e a stack

O projeto tem duas partes: uma de **ciência de dados** (Python) e um **app web** (JavaScript) que roda no celular. As duas compartilham o mesmo modelo do MediaPipe e a mesma normalização, para que o gesto treinado seja o gesto reconhecido.

```
                PYTHON (notebook Colab + scripts)                     NAVEGADOR (Chrome Android)
 ┌───────────────────────────────────────────────────────┐     ┌──────────────────────────────────────────┐
 │ HaGRIDv2 (landmarks) ─┐                               │     │ câmera traseira (getUserMedia)            │
 │                        ├→ normalização → treino/aval. │     │   → MediaPipe Hand Landmarker (WASM/GPU)  │
 │ coleta própria (CSV) ──┘    (por pessoa)  → MLP       │     │   → normalização (mesma do Python)        │
 │                                  │                     │     │   → MLP (pesos JSON) → gesto              │
 │                                  └─ exporta pesos ────────────→ máquina de estados: segurar/girar/soltar│
 │                                     modelo_gestos.json │     │   → física (gravidade, quique, arremesso) │
 └───────────────────────────────────────────────────────┘     │   → R3F/three.js: tela dividida (Cardb.)   │
                                                               │     + giroscópio (DeviceOrientation)      │
                                                               └──────────────────────────────────────────┘
```

## Parte 1: ciência de dados (Python)

| Camada | Tecnologia | Por quê |
|---|---|---|
| Linguagem | **Python 3.11** | Padrão da disciplina; compatível com o MediaPipe |
| Dados | **pandas**, **NumPy** | Leitura das anotações da HaGRID e dos CSVs |
| Landmarks | **MediaPipe** (Python, Tasks API) | Mesmo modelo usado no navegador, para extrair pontos de vídeos de teste |
| Modelos | **scikit-learn**: regra (baseline), kNN, Random Forest e MLP | Rápidos, explicáveis e treinam em segundos no Colab |
| Avaliação | scikit-learn (`GroupKFold`, F1, matriz de confusão), **matplotlib** | Divisão por pessoa e figuras para o README |
| Exportação | Script próprio: pesos do MLP → `modelo_gestos.json` | Um MLP pequeno são só algumas multiplicações de matriz, então não precisa de TensorFlow.js nem de ONNX no celular |
| Notebook | **Jupyter / Google Colab** | Exigência da especificação (botão "Abrir no Colab") |
| Testes | **pytest** | Normalização, exportação e paridade com o JS |

## Parte 2: app web (celular)

| Camada | Tecnologia | Por quê |
|---|---|---|
| Framework | **Next.js** (App Router) + **TypeScript** | Estrutura organizada, rotas (`/` início, `/cardboard`, `/pc`, `/coleta`) e deploy direto na Vercel. Tudo que usa câmera ou 3D roda no cliente (`"use client"` + import dinâmico sem SSR). |
| Hospedagem | **Vercel** | HTTPS automático (exigido para a câmera) e um link novo a cada push. Para testar no celular pela rede local: `next dev --experimental-https`. |
| Visão | **@mediapipe/tasks-vision** (`HandLandmarker`, WASM + GPU, `numHands: 2`) | O mesmo modelo do Python, rodando no navegador |
| 3D | **three.js** via **React Three Fiber** + **drei** (`useGLTF`) | Cena declarativa em React e carregamento simples dos modelos GLB |
| Cardboard | Renderização estéreo própria: duas câmeras com afastamento entre os olhos, desenhadas lado a lado num `useFrame` | Funciona em qualquer Android, sem depender de WebXR |
| Fundo de realidade aumentada | `<video>` da câmera atrás do canvas transparente | Você vê a sala "através" do celular |
| Câmera e zoom | `enumerateDevices` (lista as câmeras traseiras, como a ultra-wide 0,6x) + `track.applyConstraints({ zoom })` quando `getCapabilities().zoom` existe. Senão, **zoom digital** por recorte do vídeo. | O suporte varia por aparelho; o painel do modo Cardboard mostra se o zoom é nativo ou digital. |
| Movimento da cabeça | **DeviceOrientation API** | O giroscópio gira a câmera virtual (3 graus de liberdade) |
| Física | Escrita à mão em TypeScript: gravidade, quique, atrito, arremesso | Poucas linhas; fácil de testar e explicar |
| Inferência do gesto | MLP em TypeScript puro lendo `public/modelo_gestos.json` | Menos de 1 ms por mão e por quadro |
| Objetos 3D | Modelos **GLB prontos, CC0**: [Kenney](https://kenney.nl) e [Quaternius](https://quaternius.com). Créditos em `web/CREDITOS.md` | Licença livre, sem exigência de atribuição, e leves para celular |
| Testes | **Vitest** | Máquina de estados dos gestos, escala com duas mãos, física e paridade das previsões com o Python |

## Desempenho e sensação de tempo real (testado com usuário)

A detecção das mãos é a parte mais pesada (40–80 ms por quadro no notebook de desenvolvimento). Testamos duas arquiteturas, e as duas ficaram no app, escolhidas por um botão no painel:

| Modo | Como funciona | FPS da cena | Detecções/s | Atraso | Sensação no teste |
|---|---|---|---|---|---|
| **Direto (padrão)** | detecção síncrona na thread principal; a mão é desenhada exatamente onde foi detectada | 15–20 | 15–20 | ~45–57 ms | **a melhor**: "consegui usar bem" |
| Fluido | MediaPipe num Web Worker (`web/lib/maos.worker.ts`); cena a 60 FPS; mão prevista entre detecções e seguida suavemente | 60 | 11–18 | ~50–85 ms | mais FPS, mas a mão pareceu atrasada e "travando" |

O que tentamos no modo fluido, em ordem:

1. **Interpolar** até a última detecção: a mão ficou atrasada (cerca de 50–100 ms a mais).
2. **Prever** cada ponto com 80% da velocidade: efeito serrote. A mão passava do ponto e voltava a cada detecção, e o ruído dos dedos era amplificado.
3. **Prever só o deslocamento da mão** com 50% da velocidade e segui-lo suavemente: melhorou, mas o tempo de detecção variava muito (46–83 ms) porque o MediaPipe e a cena 3D disputavam a mesma GPU.

**Lição para a apresentação:** FPS alto não é o mesmo que tempo real. Para interação com as mãos, a **latência e a regularidade** importam mais que a fluidez da cena. Escolhemos o modo direto por um **teste com usuário**, não pela métrica de FPS.

Outras opções no painel: GPU/CPU (a CPU foi cerca de 3x mais lenta: 143 ms) e **suavização** One Euro (desligada por padrão, porque somava atraso).

## Modo PC (webcam do computador)

- Mesmo classificador, mesmas interações e mesma física. Só muda a "casca":
  - webcam **frontal** (imagem espelhada, como um espelho);
  - fundo com **cenário virtual** (céu ou sala simples do drei `Environment`), sem mostrar a câmera;
  - visão única, sem tela dividida.
- As mãos viram **cursores 3D** (esfera ou esqueleto da mão) dentro da cena, para você ver onde está pegando.
- Serve como **ambiente de desenvolvimento** (tudo é testado no PC antes de ir para o celular) e como **segundo cenário de avaliação**.

## Como mão e objeto se encontram

1. O MediaPipe devolve os 21 pontos da mão na imagem (x, y e uma profundidade relativa z por ponto).
2. **Profundidade** da mão: estimada pelo tamanho aparente dela. Padrão "espelho": aproximar a mão da câmera a traz para perto de você. O modo "empurrar" fica como opção no painel.
3. O ponto de pegada vira um "cursor" 3D: o centro da palma com a mão aberta, e **a pinça (meio das pontas do polegar e do indicador)** com `PUNHO` ou `PINCA`. **No instante em que a mão fecha** perto de um objeto, ele é agarrado e desliza (cerca de 150 ms) para **a frente das pontas dos dedos**, com a borda encostando nelas, na direção pulso → dedos.
4. **Segurar com histerese:** depois de pegar, o objeto só é solto com a mão **claramente aberta** (`ABERTA`). Ao girar a mão, o classificador pode ler `OUTRO`/`APONTAR` por alguns quadros, e isso não derruba mais o objeto. Se a detecção da mão falhar por menos de 0,35 s, ela continua segurando.
5. **Rotação em dois eixos**, acumulada quadro a quadro (sem saltos em ±180°):
   - **giro no plano da imagem** (pulso → base do dedo médio) gira o objeto em Z;
   - **giro do antebraço**, "como uma maçaneta" (linha dos nós dos dedos no plano x–z, usando o z do MediaPipe), gira o objeto em Y.
6. **Arremesso:** ao abrir a mão, o objeto sai com a velocidade média da mão nos últimos ~120 ms. Daí em diante, a física (gravidade, quique, paredes) assume.
7. **Escala com duas mãos:** com `PINCA` nas duas mãos sobre o mesmo objeto, a escala vira `escala0 × d/d0` (0,3x–3x).
8. **Filtro de estabilidade** do gesto (3 de 5 leituras) contra quadros isolados.
9. **Física de contato, no estilo Meta Quest:**
   - os objetos são esferas que colidem entre si (mesma massa, restituição 0,35), e o objeto segurado empurra os outros;
   - a **mão empurra** com 14 pontos (pontas, falanges do meio, nós dos dedos e palma), como corpo cinemático, mas **só quando se move a mais de 0,8 unidade/s**. Chegando devagar, a mão atravessa e pode pegar o objeto sem derrubá-lo;
   - **sem tunelamento:** a mão rápida pula 10–30 cm entre duas detecções (cerca de 20/s). Por isso cada ponto **varre** o segmento da leitura anterior até a atual, como uma cápsula, e toda bolinha no caminho é empurrada. A normal vem do primeiro contato ao longo do trajeto;
   - a varredura usa só o deslocamento da **mão inteira** (palma): fechar os dedos para pegar não "dá um tapa" no objeto.
10. **Cenários:**
    - "objetos 3D" (moeda, troféu, caminhão);
    - "piscina de bolinhas": 90 bolinhas que assentam no fundo, testado para não se sobreporem e ficarem paradas.
11. **Mão "fantasma":** luva translúcida (tubos, articulações e palma com iluminação, opacidade cerca de 0,5), desenhada por cima. O objeto segurado continua **opaco** e brilha.

## Estrutura do repositório (prevista)

```
2026-2-holograma-virtual/
├── README.md, LICENSE, requirements.txt
├── docs/                      # escopo, dados, ética, arquitetura, plano
├── src/holograma/             # Python: dados, normalização, treino, avaliação, exportação
├── notebooks/holograma_colab.ipynb
├── data/
│   ├── README.md              # fontes, licenças, protocolo de coleta
│   └── landmarks/             # CSVs (só números)
├── results/                   # métricas e figuras
├── web/                       # app Next.js (TypeScript)
│   ├── app/                   # rotas: / (início), /cardboard, /pc, /coleta
│   ├── components/            # cenas 3D (cena/), hooks de câmera e rastreamento, controles
│   ├── lib/                   # lógica pura + testes: mãos, gestos (MLP), interação, física, giroscópio, coleta
│   ├── public/modelos/        # objetos 3D CC0 (GLB + textura)
│   ├── public/modelo_gestos.json
│   └── CREDITOS.md            # origem e licença de cada modelo 3D
└── tests/                     # pytest
```

## O que já existe do projeto anterior

Será **copiado e adaptado** do projeto de Libras, com testes:

- normalização dos landmarks (proporção, translação, escala, espelhamento);
- avaliação por pessoa, teste entre domínios e ablação da normalização;
- filtro de estabilidade (frames isolados não disparam ações).
