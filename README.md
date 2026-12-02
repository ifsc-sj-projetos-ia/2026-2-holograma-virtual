# Holograma Virtual

[![Abrir no Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/ifsc-sj-projetos-ia/2026-2-holograma-virtual/blob/main/notebooks/holograma_colab.ipynb)
![Licença MIT](https://img.shields.io/badge/c%C3%B3digo-MIT-green)
![Dados CC BY-SA](https://img.shields.io/badge/dados-CC%20BY--SA%204.0-blue)
![Testes](https://img.shields.io/badge/testes-122%20web%20%C2%B7%2017%20python-brightgreen)

Segure, gire, arremesse e redimensione objetos 3D **com as próprias mãos**: no **celular**, em realidade aumentada ou virtual (com ou sem Cardboard), ou na **webcam** do computador. Um classificador treinado reconhece o gesto da mão a partir dos 21 pontos detectados pelo MediaPipe — tudo no navegador, sem enviar imagens a servidores.

<p align="center">
  <img src="docs/img/demo_laser_info.gif" alt="Modo Celular em VR: o laser da mão mira o troféu, um anel de progresso aparece e abre o cartão com o nome e a dica; depois a mão pega o caminhão de longe" width="720">
  <br>
  <sub>Modo Celular (fundo VR), gravado no aparelho: o laser da mão mira um objeto e, parado sobre ele, abre o cartão de informação; pinçar pega o objeto, mesmo de longe.</sub>
</p>

<p align="center">
  <b><a href="https://holograma-virtual.nicolasarthur.dev">Abrir a demo</a></b> ·
  <a href="https://holograma-virtual.nicolasarthur.dev/apresentacao">Slides</a> ·
  <a href="docs/06_apresentacao.md">Roteiro da apresentação</a> ·
  <a href="https://colab.research.google.com/github/ifsc-sj-projetos-ia/2026-2-holograma-virtual/blob/main/notebooks/holograma_colab.ipynb">Notebook no Colab</a>
</p>

> Projeto da disciplina **ICD — Introdução à Ciência de Dados**, ADS, IFSC Campus São José, 2026-2 · Nicolas Arthur · Prof. Ramon Mayor Martins.

### Resultados em um olhar

| Onde | Só HaGRID | Com a coleta própria (app) | Ganho principal |
|---|---|---|---|
| HaGRID — 2.081 pessoas que o modelo não viu (E1) | **0,988** F1 (regras: 0,763) | — | aprender o gesto bate regras feitas à mão |
| Webcam do PC (E2 → E4) | 0,76 | **0,91** | pinça: 54% → 90% |
| Celular, câmera traseira em 1ª pessoa (E2 → E4) | 0,72 | **0,95** | punho: 0,78 → 0,96 |

<sub>F1-macro. A coleta própria é de 1 pessoa (personalização, não generalização); detalhes e ressalvas em [Modelo e resultados](#modelo-e-resultados).</sub>

### Modos e cenários

| Modo | Rota | O que é |
|---|---|---|
| **Celular** | `/ar` | WebXR + ARCore (6DoF): os objetos ficam presos a uma mesa no mundo real e dá para caminhar até eles. Fundo **AR** (câmera) ou **VR** (ambiente virtual); com ou sem **Cardboard** (tela dividida). A mão 3D é projetada pela câmera real, em metros |
| **Computador** | `/pc` | Webcam e uma sala virtual escura |
| **Coleta** | `/coleta` | Grava gestos rotulados (só coordenadas), no computador ou no celular, e exporta CSV para treinar e avaliar o modelo |
| Modo simples | `/cardboard` | Celulares sem ARCore: só giroscópio (3DoF) |

**Cenários:** Sistema Solar, Pomar e Fazenda (educação infantil, com informações faladas), Oficina (engenharia: um redutor de engrenagens com vista explodida), Objetos 3D e Piscina de bolinhas.

**Sumário:** [Problema](#problema-e-motivação) · [Como funciona](#como-funciona) · [Dados](#dados) · [Modelo e resultados](#modelo-e-resultados) · [Como executar](#instruções-de-execução) · [Estrutura](#estrutura) · [Relatório](#documentação-relatório-curto) · [Licenças](#licenças-e-créditos)

## Problema e motivação

Óculos de realidade mista que permitem manipular hologramas com as mãos (HoloLens, Vision Pro) custam milhares de reais. Um celular comum com um Cardboard de cerca de R$ 30, ou a webcam de um notebook, já tem câmera e tela suficientes. Falta **entender o que a mão está fazendo**, em tempo real e no próprio aparelho.

O problema de IA é **classificar o gesto da mão** (`ABERTA`, `PUNHO`, `PINCA`, `APONTAR` ou `OUTRO`) a partir dos pontos da mão, com precisão e latência que permitam interagir:

| Gesto | Ação |
|---|---|
| mão livre | um **laser** sai da mão (como nas mãos do Meta Quest) e mira o objeto; apontando (☝️), ele "gruda" no objeto mais próximo |
| punho ou pinça perto de um objeto — ou com ele na mira | segura (de longe, o objeto vem até a mão); ele segue a mão e gira com ela |
| abrir a mão em movimento | arremessa (a velocidade da mão vira a do objeto) |
| mirar um objeto por 1 s (ou apontar por 0,4 s) | mostra o nome e uma curiosidade num cartão 3D, lidos em voz alta |
| duas pinças (ou duas mãos abertas, na Oficina) afastando/aproximando | redimensiona (0,3x–3x) ou abre/remonta o conjunto (vista explodida) |
| passar a mão rápido por um objeto | empurra (devagar, a mão atravessa para poder pegar) |
| as duas mãos apontando para o vazio por 3 s | reinicia a cena |

A **pinça** é medida pela geometria (distância polegar–indicador ÷ tamanho da mão, com histerese) e pode ser **calibrada** por pessoa; o modelo treinado decide punho, mão aberta e apontar.

**Impacto prático:** realidade aumentada acessível para ensino, museus e demonstrações, sem hardware caro e **sem enviar imagens a servidores**.

### Por que isso importa: aprender com as mãos

<table>
<tr>
<td width="50%" align="center"><img src="docs/img/demo_planetas.gif" alt="Sistema Solar: planetas girando; o laser da mão mira Saturno, Júpiter e o Sol e abre um cartão com uma curiosidade em cada um" width="100%"></td>
<td width="50%" align="center"><img src="docs/img/demo_oficina.gif" alt="Oficina: duas mãos em pinça afastam e o redutor de engrenagens se abre; depois a mão aponta a coroa e o pinhão e abre o cartão com a função de cada peça" width="100%"></td>
</tr>
<tr>
<td><b>Educação.</b> Manipular o que se estuda (aprendizagem ativa) costuma prender mais a atenção do que só olhar uma imagem. Aqui a criança segura um planeta, giram, comparam tamanhos e, ao mirar, ouvem uma curiosidade em voz alta — o mesmo vale para frutas e animais. Basta um celular e um Cardboard de papelão, ou a webcam da escola, sem instalar nada.</td>
<td><b>Engenharia.</b> Um conjunto mecânico fechado esconde o que importa. Com as duas mãos, o redutor se <b>abre em vista explodida</b>: dá para ver cada peça por dentro, como elas se encaixam e, apontando, a função de cada uma (por que a coroa gira mais devagar e com mais força). Sem desmontar uma peça real nem usar um software de CAD.</td>
</tr>
</table>

O objetivo não é substituir a aula, o professor ou a peça real, e sim dar um **primeiro contato concreto e barato** com algo que normalmente só se vê em foto ou em desenho. As limitações e os cuidados (crianças, segurança, privacidade) estão em [docs/03_etica_limitacoes.md](docs/03_etica_limitacoes.md).

## Como funciona

```
câmera ─→ MediaPipe Hand Landmarker (navegador, Web Worker) ─→ 21 pontos da mão
   ├─→ normalização (pulso na origem, escala da mão) ─→ MLP treinado (JSON, ~50 KB) ─→ punho · aberta · apontar · outro
   ├─→ pinça geométrica (polegar–indicador ÷ tamanho da mão, histerese, calibrável)
   └─→ mão no mundo: no Celular, projetada pela câmera do ARCore em metros (6DoF); no PC, palco virtual
         ─→ laser da mão (mira, pegar de longe, cartões de informação) ─→ interação + física ─→ three.js
```

O MediaPipe faz a parte de visão (onde estão os dedos). O **nosso modelo** decide o gesto. A mesma normalização existe em Python (treino) e TypeScript (app), e um **teste de paridade** garante que os dois dão as mesmas probabilidades. A lógica de interação (pinça, laser, mira, vista explodida, mão em metros) é TypeScript puro, com testes; os detalhes estão em [docs/04_arquitetura_stack.md](docs/04_arquitetura_stack.md).

## Dados

### HaGRIDv2 (pública)

- A maior base pública de gestos de mão: cerca de 1 milhão de imagens e 66 mil pessoas ([repositório](https://github.com/hukenovs/hagrid), [artigo](https://arxiv.org/abs/2412.01508)).
- Usamos **só o arquivo de anotações** (719 MB), que já traz os pontos da mão calculados pelo MediaPipe. **Nenhuma imagem foi baixada.**
- **Tratamento** (`python -m holograma.hagrid` → [`data/landmarks/hagrid_gestos.csv`](data/landmarks/hagrid_gestos.csv)):
  - seleção e **mapeamento** de 21 classes para os nossos 5 gestos, escolhido pela geometria dos pontos e conferido visualmente (figura abaixo);
  - descarte das mãos sem os 21 pontos;
  - subamostragem balanceada: **40.456 mãos de 11.343 pessoas**;
  - mantidas as divisões originais `train`/`val`/`test`, **separadas por pessoa**.
- **Variáveis:** `pessoa_id`, `divisao`, `classe_original`, `gesto`, idade, gênero e etnia (estimados automaticamente pela HaGRID), `x0, y0 … x20, y20`.
- **Limitações encontradas:**
  - os pontos são **só 2D** (sem profundidade);
  - o **tamanho das imagens não é informado**, o que foi tratado com aumento de dados (esticamento aleatório);
  - **89% das mãos são de pessoas rotuladas como brancas**.

| Mapeamento | Classes da HaGRID |
|---|---|
| `ABERTA` | `palm`, `stop` |
| `PUNHO` | `fist` |
| `PINCA` | `grip`, `ok` (polegar e indicador encostados) |
| `APONTAR` | `one` |
| `OUTRO` | `no_gesture` + amostra de 14 outros gestos |

![Checagem visual dos rótulos](results/rotulos_esqueletos.png)

### Coleta própria (página `/coleta`)

Grava o gesto de voluntários com ID anônimo e consentimento, **só as coordenadas da mão**, no computador (webcam) e no celular (câmera traseira, primeira pessoa). Serve para medir a mudança de domínio (experimentos E2–E4). Protocolo em [data/README.md](data/README.md).

**Até agora:** 21.580 quadros de **1 pessoa** (p01), com as duas mãos e os 5 gestos:
- 13.163 na **webcam do PC**, em 2 sessões;
- 8.417 na **câmera traseira do celular**, em primeira pessoa (vê-se as costas da mão), em 1 sessão de 26 gravações.

Ainda não há dados de outras pessoas.

## Modelo e resultados

**Features:** 42 coordenadas normalizadas. **Modelos:**
- regras escritas à mão (baseline);
- kNN;
- Random Forest;
- **MLP (64, 32)**, usado no app. O modelo do app é treinado com a HaGRID **mais** a coleta própria (`--incluir-propria`); no teste da HaGRID ele mantém F1 0,986.

**Avaliação:** acurácia e F1-macro, sempre com **pessoas que não estavam no treino**. Tudo é reproduzível no [notebook](notebooks/holograma_colab.ipynb).

### E1: HaGRID, treino → teste (2.081 pessoas novas, 10.047 mãos)

| Modelo | Acurácia | F1-macro |
|---|---|---|
| Regras (baseline) | 0,766 | 0,763 |
| kNN | 0,988 | 0,987 |
| Random Forest | 0,986 | 0,985 |
| **MLP (app)** | **0,989** | **0,988** |

![Matriz de confusão do MLP](results/e1_confusao_mlp_aumento.png)

**Análise crítica:**

- **O aprendizado importa:** as regras erram sobretudo `OUTRO` (F1 0,57) e `PUNHO` (0,69); o MLP passa de 0,97 em todos os gestos. O mais difícil é `APONTAR` (0,974).
- **Proporção da imagem** (a HaGRID não informa o tamanho das fotos): F1 de **0,984 a 0,989** em 16:9, 9:16 e 4:3. O modelo é robusto.
- **Ajuste de hiperparâmetros** (`GridSearchCV` + `GroupKFold` por pessoa): `(128, 64)` foi o melhor (0,9845), contra 0,9821 da `(64, 32)` do app. Mantivemos a menor: o ganho de 0,2 ponto percentual é da ordem da variação entre execuções, e o modelo menor é mais leve no celular.
- **E5 (vazamento):** na HaGRID, a divisão aleatória e a por pessoa dão o mesmo resultado (0,984 × 0,983), porque cada pessoa tem em mediana **1 mão** na amostra. Na coleta própria o vazamento **aparece**: veja abaixo.
- **Viés:** acurácia parecida entre os grupos de etnia estimados (0,989–0,994), mas com poucos exemplos fora do grupo majoritário (169–445 mãos).
- **Limite deste resultado:** E1 é medido no espaço da HaGRID (câmera frontal, a distância). O número que vale para o uso real é o dos experimentos **E2–E4**, a seguir.
- **O teste de uso confirmou o limite:** com a **mão vista de cima** ou **girando**, o reconhecimento piora. Duas medidas:
  - **na interação:** histerese ao segurar, para leituras incertas no meio do giro não derrubarem o objeto;
  - **nos dados:** gravar essas posições na `/coleta` e retreinar com `python -m holograma.treino --incluir-propria`, que é o experimento E4.

### E2–E4: coleta própria (1 pessoa, 2 sessões, webcam do PC)

Com uma pessoa só, a validação é **por sessão**: treina numa gravação e testa na outra, que o modelo nunca viu. Mesmo procedimento do treino do app: o lado de treino recebe aumento de dados; o de teste, não.

| Experimento | Treino | F1 (média das 2 sessões) | Treina na 1ª → testa na 2ª |
|---|---|---|---|
| E2 | só HaGRID | 0,760 | 0,799 |
| E3 | só a coleta própria | 0,870 | 0,908 |
| **E4 (app)** | **HaGRID + coleta própria** | **0,912** | **0,954** |
| E5 | coleta própria, divisão **aleatória** | 0,995 (inflado) | — |

![Acerto por gesto: E2 × E4](results/e2_e4_por_gesto_pc.png)

- **Mudança de domínio confirmada:** o modelo da HaGRID cai de 0,988 para 0,76 na webcam. O pior gesto é `PINCA`: só 54% de acerto, confundida com `PUNHO` e `OUTRO`.
- **Poucos dados do domínio certo resolvem muito:** com uma sessão da própria pessoa, `PINCA` vai para 90% e o F1 para 0,91. Combinar as duas fontes (E4) é melhor que usar só uma.
- **Os dois sentidos diferem:** treinar na 1ª sessão e testar na 2ª dá 0,95; o inverso dá 0,79. A 1ª sessão é quase toda `PINCA` e tem pouco `OUTRO`, então ensina pouco sobre as outras classes.
- **Vazamento (E5):** a divisão aleatória dá **0,995**, porque quadros quase iguais da mesma gravação caem no treino e no teste. A divisão por sessão dá 0,87–0,91. É o motivo de nunca dividir quadros ao acaso.
- **Limite:** isso mede **personalização** (a mesma pessoa, a mesma webcam), não generalização. Para pessoas novas faltam voluntários; com ≥ 2 pessoas o código passa sozinho a validar por pessoa.

### E2–E4 no celular (câmera traseira, primeira pessoa)

Uma pessoa e uma sessão: a validação é **por gravação** (treina em umas gravações de 10 s e testa em outras).

| Experimento | Treino | F1 no celular | Punho | Pinça |
|---|---|---|---|---|
| E2 | só HaGRID | 0,717 | 0,78 | 0,63 |
| Transferência | HaGRID + coleta do **PC** | 0,844 | 0,79 | 0,85 |
| E3 | só a coleta do celular | 0,920 | 0,95 | 0,95 |
| **E4 (app)** | **HaGRID + coleta do celular** | **0,954** | **0,96** | **0,98** |
| E5 | divisão aleatória | 0,993 (inflado) | — | — |

- **O celular é o domínio mais difícil:** em primeira pessoa a câmera vê as costas da mão, ao contrário da HaGRID e da webcam. Só com a HaGRID o F1 cai para 0,72.
- **A coleta do PC ajuda, mas não basta:** ela leva o F1 a 0,84, mas o punho continua em 0,79.
- **Dados do domínio certo resolvem:** com a coleta do celular o F1 vai a 0,95, e o punho a 0,96. É o modelo publicado no app.
- **Pinça:** no app ela já não depende do modelo. É medida pela geometria (distância polegar–indicador / tamanho da mão, com histerese) e calibrada por pessoa. A coluna "Pinça" mostra o modelo, não o que o app usa.
- **Limite:** continua sendo personalização (uma pessoa). Os F1 por grupo de gravações variam bastante (0,56 a 0,97), porque cada grupo tem poucos gestos.

### Desempenho no navegador (notebook de desenvolvimento, Chrome, GPU)

| Modo de rastreamento | FPS da cena | Detecções/s | Atraso captura→resultado | No teste de uso |
|---|---|---|---|---|
| **Direto (padrão)** | 19–28 | 18–27 | 31–57 ms | **o preferido** |
| Fluido (Web Worker + predição) | 60 | 11–18 | 50–85 ms | pareceu atrasado e "travando" |

**Lição:** FPS alto não é o mesmo que tempo real. Para interagir com as mãos, **latência e regularidade** pesam mais. Detalhes em [docs/04_arquitetura_stack.md](docs/04_arquitetura_stack.md).

## Instruções de execução

### Notebook (treino e avaliação, recomendado)

Clique em **Abrir no Colab** no topo. O notebook clona o repositório, instala as dependências e roda tudo a partir do CSV versionado. Leva cerca de 1 minuto.

### Python local (3.10–3.12)

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt && pip install -e .
python -m pytest                  # testes
python -m holograma.treino        # E1: avalia regra/kNN/RF/MLP e exporta web/public/modelo_gestos.json
python -m holograma.experimentos  # E2–E5, proporção, ajuste e figura dos rótulos (~1 min)
python -m holograma.treino --incluir-propria   # treina com HaGRID + coleta própria e exporta o modelo do app
```

`python -m holograma.hagrid` só é necessário para **regerar** o CSV, e exige o `annotations.zip` da HaGRIDv2 em `data/external/hagrid/` (ver [data/README.md](data/README.md)).

### App web (Node 20+)

```bash
cd web
npm install       # também copia o runtime do MediaPipe para public/
npm run dev       # http://localhost:3000
npm test          # 122 testes: gestos, pinça, laser, interação, física, AR (mão em metros), coleta e paridade com o Python
```

- **Computador:** abra `/pc`, escolha a webcam e clique em **Iniciar câmera**. "calibrar pinça" no painel ajusta a pinça à sua mão.
- **Celular:** precisa de **HTTPS** e de um Android com **ARCore** e Chrome. A versão publicada está em <https://holograma-virtual.nicolasarthur.dev> (Vercel, *Root Directory* `web`). Abra **Celular**, escolha o fundo (AR/VR) e se vai usar Cardboard, toque em **Entrar** e deixe a **rotação automática** ligada. O menu `···` (embaixo) tem cenário, altura da mesa, "trazer para a frente", voz e calibrar pinça.
- **Testar o AR no PC (desenvolvimento):** `npm run dev` e abra `/ar?emular=1` — um celular emulado (IWER) substitui o WebXR; o mesmo `?emular=1` em `/pc` expõe `window.__holograma` para injetar mãos sintéticas.
- **Coleta:** abra `/coleta`, escolha computador ou celular, preencha o ID anônimo, marque o consentimento, grave cada gesto e baixe o CSV (um arquivo por sessão) para `data/landmarks/`; depois `python -m holograma.treino --incluir-propria`.

## Estrutura

```
├── src/holograma/      # Python: extração da HaGRID, normalização, treino, experimentos, coleta
├── tests/              # pytest
├── notebooks/          # notebook do Colab (executado, com saídas)
├── data/               # README dos dados + landmarks/ (CSVs derivados; nenhuma imagem)
├── results/            # métricas (JSON) e figuras
├── docs/               # relatório: escopo, dados, ética, arquitetura, plano, apresentação
└── web/                # app Next.js: app/ (rotas), components/ (cena 3D, câmera), lib/ (lógica pura + testes)
```

## Documentação (relatório curto)

| Arquivo | Conteúdo |
|---|---|
| [docs/01_escopo_requisitos.md](docs/01_escopo_requisitos.md) | Problema, escopo, requisitos funcionais e não funcionais |
| [docs/02_dados.md](docs/02_dados.md) | Fontes, variáveis, pré-processamento, divisão e experimentos |
| [docs/03_etica_limitacoes.md](docs/03_etica_limitacoes.md) | Vieses, privacidade, segurança e limitações |
| [docs/04_arquitetura_stack.md](docs/04_arquitetura_stack.md) | Arquitetura, stack e desempenho |
| [docs/05_plano_execucao.md](docs/05_plano_execucao.md) | Plano de 4 semanas e status |
| [docs/06_apresentacao.md](docs/06_apresentacao.md) | Roteiro da apresentação (10–15 min) |

## Licenças e créditos

- **Código:** [MIT](LICENSE).
- **Dados derivados da HaGRIDv2** (`data/landmarks/hagrid_gestos.csv`): CC BY-SA 4.0, com atribuição aos autores da HaGRID (ver [data/README.md](data/README.md)).
- **Modelos 3D:** Kenney (CC0). **Texturas dos planetas:** Solar System Scope (CC BY 4.0). **Fonte 3D:** Geist (OFL). **Detecção de mãos:** Google MediaPipe (Apache-2.0). Ver [web/CREDITOS.md](web/CREDITOS.md).
