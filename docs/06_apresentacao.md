# 6. Roteiro da apresentação (12 min + perguntas)

Segue os tempos da especificação: pitch (2) + IA e dados (3) + demo (5) + resultados (3).

**Slides (38):** <https://holograma-virtual.nicolasarthur.dev/apresentacao>, servidos pelo próprio site a partir de `web/public/apresentacao/`. Setas ou clique para avançar, `F` para tela cheia, `#n` no endereço abre o slide n.

**Demo:** <https://holograma-virtual.nicolasarthur.dev> · **Repositório:** <https://github.com/ifsc-sj-projetos-ia/2026-2-holograma-virtual>

## Antes de começar (checklist)
- [ ] Notebook com o app aberto em `/pc`, webcam escolhida e câmera iniciada. Testar a iluminação.
- [ ] Celular com o modo **Celular** (`/ar`) aberto no Chrome, rotação automática ligada, câmera permitida, pinça calibrada e Cardboard recortado.
- [ ] **Vídeo de backup** da demo aberto numa aba, para o caso de a câmera ou a rede falharem.
- [ ] Notebook do Colab aberto, já executado, para mostrar se perguntarem.

## 1. Pitch: problema e motivação (2 min)
- Óculos que manipulam hologramas com as mãos custam milhares de reais. Mostrar uma foto de HoloLens ou Vision Pro.
- A pergunta: **dá para fazer uma versão simples com um celular e um Cardboard de R$ 30?** O que falta é a IA entender a mão.
- Aplicações: educação (peças, frutas e animais em 3D), museus, demonstrações. E sem enviar imagem nenhuma para a nuvem.

## 2. Abordagem de IA e dados (3 min)
- **Pipeline:** câmera → MediaPipe (21 pontos) → **nosso classificador** → interação. O MediaPipe acha os dedos; o modelo decide o gesto.
- **Dados:** HaGRIDv2. Usamos só as anotações, sem baixar nenhuma imagem: 40 mil mãos de 11 mil pessoas, divididas **por pessoa**.
- **Decisões de dados** (o que vale nota):
  - o mapeamento das classes foi escolhido pela **geometria** e conferido **visualmente** (slide com os esqueletos);
  - a HaGRID não informa o tamanho das imagens → aumento de dados com esticamento, mais o teste de robustez;
  - normalização igual em Python e no navegador, com **teste de paridade**.
- **Modelos:** regras (baseline) × kNN × Random Forest × **MLP**.

## 3. Demonstração (5 min)
1. **PC (2 min):** mostrar a mão holográfica, pegar a moeda, girar, **arremessar** o troféu e **redimensionar** o caminhão com as duas mãos. No painel, trocar **MLP → regras** e mostrar que as regras erram mais, principalmente o punho.
2. **Cardboard (2 min):** colocar no rosto (ou passar para um colega), mostrar a tela dividida, o giroscópio e pegar um objeto "no ar".
3. **Coleta (1 min):** mostrar a página `/coleta`: consentimento, gravação de um gesto e o CSV com **só números**.

> Se algo falhar: vídeo de backup. Não tente depurar ao vivo.

## 4. Resultados, lições e próximos passos (3 min)
- **E1:** MLP com **F1 0,988** × regras 0,763, em 2.081 pessoas que o modelo nunca viu. Mostrar a matriz de confusão; o gesto mais difícil é `APONTAR`.
- **Análise crítica:**
  - o modelo é robusto à proporção da imagem (0,984–0,989);
  - o ajuste de hiperparâmetros mostrou que um modelo 4× maior só ganharia 0,2 ponto percentual, então ficamos com o menor;
  - na HaGRID não há vazamento, porque há só 1 mão por pessoa.
- **E2–E4 (coleta própria, 1 pessoa, 2 sessões na webcam):** o modelo da HaGRID cai para **0,76** (a pinça acerta só 54%). Treinando também com a outra sessão (E4, o modelo do app) sobe para **0,91**, e a pinça para 90%. Mostrar a figura por gesto.
  - Vazamento visível: divisão aleatória dá 0,995, por sessão 0,87–0,91.
  - Ressalva: é personalização (a mesma pessoa), não generalização.
- **Viés:** 89% das mãos são de pessoas rotuladas como brancas. A acurácia é parecida entre os grupos, mas os grupos pequenos têm pouca amostra.
- **Lição de engenharia:** *FPS alto não é tempo real.* O modo "fluido" a 60 FPS pareceu pior no teste de uso que o "direto" a cerca de 20 FPS. Para interação, a **latência** importa mais.
- **Próximos passos:**
  - coleta com outras pessoas e no Cardboard, para medir a generalização (E3/E4 por pessoa);
  - incluir `point` (apontar de lado) nos dados;
  - mais objetos 3D (frutas, animais, peças);
  - testes de usabilidade no celular.

## Perguntas prováveis
- **"Por que não treinar uma CNN nas imagens?"** O MediaPipe já resolve a visão (dedos). Classificar 42 números é rápido (< 1 ms), funciona no celular e não exige baixar centenas de GB de imagens.
- **"98,8% não é bom demais?"** É no espaço da HaGRID (câmera frontal). No uso real, medido no E2 com a webcam, ele cai para 0,76. Por isso a coleta existe: com ela, o modelo do app chega a 0,91.
- **"E a privacidade?"** Nenhuma imagem sai do aparelho. A coleta guarda só coordenadas, com ID anônimo e consentimento.
