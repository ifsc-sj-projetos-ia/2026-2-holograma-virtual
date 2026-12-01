# 5. Plano de Execução (4 semanas)

Segue o cronograma da especificação. 👤 = precisa de você (decisão, coleta ou teste no celular).

## Semana 1: Escopo e dados

- [x] Definir problema, escopo, requisitos, ética e stack (`docs/`).
- [ ] 👤 Validar o tema com o professor.
- [x] 👤 Cardboard: você vai recortar o papelão para liberar a câmera traseira.
- [x] 👤 Download das anotações da HaGRIDv2 (719 MB) autorizado. Ler a licença (PDF).
- [x] Inspecionar as anotações: classes, número de pessoas, formato dos landmarks (**só 2D**), metadados. Mapeamento das 5 classes fechado pela geometria (`PINCA` = `grip` + `ok`).
- [ ] Conferir visualmente algumas amostras de `point`, `grip` e `ok` (desenhando os landmarks; sem baixar imagens).
- [x] App Next.js, **modo PC primeiro** (`/pc`): webcam com **seletor de dispositivo**, MediaPipe (2 mãos), cenário virtual, mãos holográficas, painel com FPS e gesto, e troca MLP × regras.
- [ ] Modo Cardboard (`/`): câmera traseira, **seletor de câmera e zoom** e tela dividida.
- [ ] Página `/debug`: lista as câmeras e as capacidades de zoom do aparelho.
- [ ] Página `/coleta`, que grava landmarks rotulados em CSV.
- [ ] Escolher 3 modelos GLB CC0 (Kenney ou Quaternius) e registrar em `CREDITOS.md`.
- [ ] 👤 Conta na Vercel ligada ao repositório (quando o repositório existir).

## Semana 2: Preparação e baseline

- [x] Normalização 2D (Python + TypeScript) com teste de paridade.
- [x] Subamostrar e balancear a HaGRID: `data/landmarks/hagrid_gestos.csv`, com 40.456 mãos de 11.343 pessoas.
- [ ] Análise exploratória no notebook (contagens, gesto médio, PCA).
- [x] **Baseline por regra:** F1 0,763 no teste da HaGRID.
- [ ] 👤 Coleta própria: você + 4 a 7 voluntários, cerca de 2 min **no PC** + 2 min **no Cardboard** cada.
- [x] E1: HaGRID treino → teste (2.081 pessoas novas): MLP com F1 0,988. Aumento de dados: 0,987 → 0,988.
- [ ] E5 (vazamento: divisão aleatória × por pessoa).

## Semana 3: Modelagem e experimentos

- [x] kNN, Random Forest e MLP (sem ajuste fino ainda).
- [ ] Ajuste de hiperparâmetros com `GroupKFold`.
- [ ] Experimentos E2a/E2b, E3 e E4 (domínio próximo × distante e combinação de dados).
- [ ] Ablações: com e sem normalização de rotação.
- [ ] Análise de erros (matriz de confusão), desempenho por pessoa e por grupo (metadados da HaGRID).
- [x] Exportar o MLP para JSON (51 KB); teste de paridade Python × JS passando.
- [x] Interações no modo PC: segurar, mover, girar, arremessar, **escalar com duas pinças**, reiniciar, física e filtro de estabilidade (21 testes).
- [x] 👤 Primeiro teste com a webcam: profundidade no modo espelho, suavização One Euro, cenário escuro com mão de alto contraste, anel no chão como pista de profundidade, destaque do objeto ao alcance.
- [x] Desempenho: o modo "fluido" (worker + predição, 60 FPS) foi comparado com o modo "direto" (thread principal, cerca de 20 FPS). **O direto foi o preferido no teste de uso** e virou o padrão; o fluido ficou como opção (ver docs/04).
- [ ] Modo Cardboard com giroscópio.
- [ ] 👤 Medir FPS e latência no seu celular.

## Semana 4: Finalização e apresentação

- [ ] Notebook Colab executável do zero, com o botão "Abrir no Colab".
- [ ] README final com figuras e tabela de resultados; publicar o app na **Vercel**.
- [ ] Teste de usabilidade: 10 tentativas de pegar e arremessar, com taxa de sucesso.
- [ ] Slides de 10 a 15 min: pitch (2), IA e dados (3), **demo ao vivo com Cardboard** (5) e resultados (3). Gravar um **vídeo de backup** da demo.
- [ ] 👤 Criar o repositório na organização e enviar.

## Riscos e planos B

| Risco | Plano B |
|---|---|
| Cardboard tampa a câmera | Abrir um furo no papelão, ou demo sem Cardboard (celular na mão) |
| Celular lento (< 15 FPS) | Reduzir a resolução da câmera, usar o modelo "lite" e processar a mão em quadros alternados |
| Ultra-wide (0,6x) não aparece no navegador | Muitos Androids só expõem a câmera principal ao Chrome. Fica o zoom digital, mas ele só aproxima, não abre o ângulo. Conferir na página `/debug`. |
| Duas mãos derrubam o FPS | Escala com duas mãos ativada só quando a segunda mão aparece; `numHands` ajustável |
| HaGRID sem pinça equivalente | `PINCA` só com a coleta própria; isso vira um achado da análise |
| Domínio muito diferente (E2 ruim) | É exatamente o resultado que justifica a coleta própria (E3 e E4) |
| Profundidade instável | Segurar por proximidade em 2D (x e y) com tolerância maior em z |
