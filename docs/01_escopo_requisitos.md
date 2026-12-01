# 1. Escopo e Requisitos

## Problema

Óculos de realidade mista que permitem manipular objetos 3D com as mãos (como HoloLens e Apple Vision Pro) custam milhares de reais. Um celular Android comum e um Cardboard de cerca de R$ 30 têm câmera, tela e sensores suficientes para uma versão simples dessa experiência. Falta o principal: **entender o que a mão está fazendo**.

O problema de IA deste projeto é **reconhecer gestos da mão em tempo real, em primeira pessoa (câmera traseira), num celular**, com precisão e latência suficientes para segurar, girar e arremessar objetos virtuais.

## Usuários e aplicações

- Estudantes e curiosos que querem experimentar realidade aumentada sem equipamento caro.
- Aplicações futuras: visualizar peças 3D, material educativo (frutas, animais, insetos) e museus. **Fora do escopo** deste protótipo.

## Escopo

**Dentro do escopo**

- Um app web com **dois modos**, que compartilham o mesmo classificador e as mesmas interações:
  - **Modo PC** (rota `/pc`): webcam frontal do computador. A câmera **não** aparece; a tela mostra um **cenário virtual** com os objetos 3D, e as mãos aparecem como cursores 3D. Não é realidade aumentada. Serve para usar e testar em qualquer computador, inclusive durante o desenvolvimento.
  - **Modo Cardboard** (rota `/cardboard`): **Chrome do Android** com a câmera traseira ligada ao fundo (realidade aumentada por vídeo).
- **Modo Cardboard:** tela dividida em duas metades (olho esquerdo e direito), e o giroscópio gira a cena junto com a cabeça.
- **Objetos 3D prontos**, no formato glTF/GLB e com licença CC0 (Kenney, Quaternius), por exemplo uma fruta, um animal e um brinquedo. Há física básica: gravidade e quique no "chão". Se um modelo falhar, entram primitivas (cubo, esfera).
- **Câmera ajustável:** seletor entre as câmeras traseiras (principal ou ultra-wide 0,6x, quando o aparelho expõe as duas) e controle de **zoom**. Usa o zoom nativo da câmera quando existe, e zoom digital (recorte) quando não. A escolha fica salva no celular.
- **Até duas mãos**, cada uma classificada em 5 classes de gesto:

| Gesto | Classe | Ação no app |
|---|---|---|
| ✋ mão aberta | `ABERTA` | cursor; soltar o objeto |
| ✊ punho | `PUNHO` | segurar o objeto (pegada forte) |
| 🤏 pinça (polegar + indicador) | `PINCA` | segurar o objeto (pegada fina) |
| ☝️ apontar | `APONTAR` | parado por 2 s: reinicia a cena |
| outra posição ou transição | `OUTRO` | nenhuma ação |

- **Interações:**
  - **segurar** (punho ou pinça perto do objeto) e **mover**;
  - **girar** (girar o pulso segurando);
  - **arremessar** (abrir a mão em movimento; a velocidade da mão vira a velocidade do objeto);
  - **escalar com as duas mãos:** fazer pinça com as duas mãos sobre o objeto e afastar ou aproximar as mãos. A razão entre a distância atual e a inicial multiplica o tamanho, com limite de 0,3x a 3x.
- O **classificador de gestos** é treinado em Python e exportado para rodar no navegador.

**Fora do escopo**

- Gestos dinâmicos aprendidos: o arremesso e a escala são calculados pela posição das mãos, não por um modelo de sequência.
- Mapeamento do ambiente (os objetos não ficam presos à mesa) e iPhone.
- Modelar objetos 3D: só usamos modelos prontos.

## Requisitos funcionais

| ID | Requisito |
|---|---|
| RF01 | Modo Cardboard: o app deve exibir a câmera traseira como fundo, em tela cheia ou dividida. Modo PC: deve exibir um cenário virtual (sem a imagem da câmera), com uma miniatura opcional da webcam para depuração. |
| RF02 | O app deve detectar a mão com o MediaPipe Hand Landmarker no navegador e desenhar os pontos da mão. |
| RF03 | O app deve classificar o gesto em uma das 5 classes com o modelo treinado, mostrando a classe e a confiança no modo de depuração. |
| RF04 | Com `PUNHO` ou `PINCA` perto de um objeto, o objeto deve passar a seguir a mão. |
| RF05 | Ao girar o pulso enquanto segura, o objeto deve girar junto. |
| RF06 | Ao mudar para `ABERTA` enquanto segura, o objeto deve ser solto com a velocidade recente da mão (arremesso), sob gravidade. |
| RF07 | `APONTAR` mantido por 2 s deve reiniciar a cena. |
| RF08 | O modo Cardboard deve usar o giroscópio (DeviceOrientation) para girar a visão da cena. No modo PC, a visão é fixa (o mouse pode girar a câmera). |
| RF09 | O repositório deve ter scripts e um notebook para extrair landmarks, treinar, avaliar e exportar o modelo. |
| RF10 | Deve haver uma ferramenta de coleta que grava landmarks rotulados **sem salvar imagens**. |
| RF11 | Com `PINCA` nas duas mãos sobre o mesmo objeto, a variação da distância entre as mãos deve escalar o objeto (de 0,3x a 3x). |
| RF12 | O usuário deve poder escolher a câmera traseira e ajustar o zoom (nativo quando disponível, digital caso contrário). A escolha é lembrada. |
| RF13 | O app deve carregar objetos 3D prontos (GLB) com licença livre, com créditos e licenças listados em `CREDITOS.md`. |

## Requisitos não funcionais

| ID | Requisito |
|---|---|
| RNF01 | Desempenho: ≥ 15 FPS e atraso câmera→resultado < 100 ms, com a classificação do gesto em < 5 ms. **Medido no PC:** 19–28 FPS, 31–57 ms de atraso, MLP < 1 ms. No celular ainda falta medir. |
| RNF02 | Privacidade: todo o processamento acontece no celular, e nenhuma imagem é enviada ou salva. |
| RNF03 | Reprodutibilidade: treino no Colab com semente fixa e versões fixas, e um teste que garante que Python e JavaScript dão a mesma previsão. |
| RNF04 | Acesso: o app abre por um link HTTPS (Vercel), sem instalar nada. |
| RNF05 | Conforto: há uma opção para desligar a tela dividida e usar o celular na mão. |

## Métricas de sucesso

- **F1-macro dos gestos no conjunto de teste com pessoas não vistas no treino**, comparado com o baseline por regra.
- **Generalização de domínio:** um modelo treinado só com a HaGRIDv2 (câmera frontal, a distância) testado na coleta própria (câmera traseira, primeira pessoa). Quanto cai, e quanto a coleta própria recupera?
- Latência e FPS medidos no celular.
- Taxa de sucesso das tarefas na demo: em 10 tentativas, quantas vezes consegue pegar e arremessar um objeto.
