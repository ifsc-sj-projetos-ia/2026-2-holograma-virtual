# 5. Plano de Execução e status

Segue o cronograma da especificação (4 semanas). ✅ feito · 👤 depende de você (decisão, pessoas ou celular) · ⏳ pendente.

## Semana 1: Escopo e dados
- ✅ Problema, escopo, requisitos, ética e stack (`docs/`).
- ✅ Download das anotações da HaGRIDv2 (licença lida e registrada em `data/README.md`).
- ✅ Inspeção das anotações: pontos **só 2D**, `user_id`, metadados; mapeamento das 5 classes pela geometria e checagem visual.
- 👤 Validar o tema com o professor.

## Semana 2: Preparação e baseline
- ✅ Normalização 2D em Python e TypeScript, com teste de paridade.
- ✅ CSV balanceado da HaGRID: 40.456 mãos de 11.343 pessoas.
- ✅ Baseline por regras (F1 0,763) e análise exploratória no notebook (contagens, demografia, esqueletos, PCA).
- ✅ E5 na HaGRID (aleatória 0,984 × por pessoa 0,983) e na coleta própria (aleatória 0,995 × por sessão 0,87–0,91: vazamento).

## Semana 3: Modelagem e experimentos
- ✅ kNN, Random Forest e MLP. **E1: MLP com F1 0,988** em 2.081 pessoas novas.
- ✅ Ajuste de hiperparâmetros (`GridSearchCV` + `GroupKFold`): mantido `(64, 32)`.
- ✅ Robustez à proporção da imagem (F1 0,984–0,989).
- ✅ Viés por grupo demográfico estimado.
- ✅ Exportação do MLP para JSON (~50 KB) + teste de paridade Python × TypeScript.
- ✅ App:
  - modo PC;
  - modo Cardboard (câmera traseira, tela dividida, giroscópio, seletor de câmera e zoom);
  - página de coleta;
  - modelos 3D CC0;
  - interações (segurar, girar, arremessar, escalar com duas pinças, reiniciar).
- ✅ Desempenho: modo **direto** (padrão, preferido no teste de uso) × modo **fluido** (Web Worker + predição).
- ✅ Teste de uso no PC revelou dois problemas:
  - o objeto caía ao girar a mão;
  - a mão vista de cima era mal reconhecida.

  Correções:
  - **histerese** (só solta com mão aberta, com carência de 0,35 s se a detecção falhar);
  - **rotação em dois eixos** (plano da imagem e antebraço);
  - opção `--incluir-propria` no treino.
- ✅ **Coleta própria do autor:** 2 sessões na webcam do PC (13.163 quadros). E2 0,76 → E4 0,91 (validação por sessão); o modelo do app já é treinado com ela.
- 👤 ⏳ **Coleta com outras pessoas** (3 a 5 voluntários, cerca de 3 min cada no PC e, se possível, no Cardboard), **incluindo a mão vista de cima e girando**. Depois:
  - `python -m holograma.experimentos` passa a validar E3/E4 por pessoa (generalização);
  - `python -m holograma.treino --incluir-propria` gera o modelo final do app.

## Semana 4: Finalização e apresentação
- ✅ Notebook do Colab executado, com saídas e o botão "Abrir no Colab" (que funciona depois que o repositório existir na organização).
- ✅ README final com figuras e tabelas; relatório curto em `docs/`.
- ✅ Roteiro (`docs/06_apresentacao.md`) e slides.
- 👤 ⏳ Testar o Cardboard **num celular**: publicar na Vercel e medir FPS e latência no Android.
- 👤 ⏳ Teste de usabilidade: 10 tentativas de pegar e arremessar, com taxa de sucesso.
- 👤 ⏳ Gravar um **vídeo de backup** da demo e ensaiar com cronômetro.
- 👤 ⏳ Criar o repositório na organização e enviar.

## Riscos e planos B

| Risco | Plano B |
|---|---|
| Cardboard tampa a câmera | Recortar o papelão, ou demo sem Cardboard (celular na mão, "Tela única") |
| Celular lento (< 15 FPS) | Reduzir a resolução, testar o modo "fluido" ou usar CPU/GPU pelo painel |
| Ultra-wide (0,6x) não aparece no navegador | Muitos Androids só expõem a câmera principal ao Chrome; fica o zoom digital (só aproxima) |
| Coleta própria não sair a tempo | Apresentar E1 + análise crítica e deixar E2–E4 como próximo passo, com o código e a página prontos |
| Demo ao vivo falhar | Vídeo de backup + modo PC no notebook |
