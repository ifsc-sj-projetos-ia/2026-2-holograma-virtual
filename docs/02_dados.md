# 2. Dados

O classificador recebe **apenas os 21 pontos (x, y, z) da mão** detectados pelo MediaPipe, nunca a imagem. São usadas duas fontes.

## Fonte 1: HaGRIDv2 (pública)

- **O que é:** a maior base pública de gestos de mão, com cerca de 1,08 milhão de imagens, 33 gestos + `no_gesture` e cerca de 66 mil pessoas. Repositório: <https://github.com/hukenovs/hagrid>. Artigo: <https://arxiv.org/abs/2412.01508>.
- **Por que serve:** o arquivo de anotações (`annotations_with_landmarks/annotations.zip`, **719 MB**) já traz os **landmarks da mão** calculados pelo MediaPipe. Assim, **não é preciso baixar as imagens**, que somam centenas de GB. As anotações também trazem:
  - `user_id`, que permite dividir treino e teste **por pessoa**;
  - metadados de idade, gênero e etnia estimados automaticamente, úteis para a análise de viés.
- **Licença:** variante de CC BY-SA 4.0. Ler o PDF em `license/en_us.pdf` do repositório **antes** de versionar dados derivados. O download depende de autorização.
- **Conteúdo verificado** (arquivo baixado em 01/12/2026): 34 classes, com JSONs separados por `train`/`val`/`test`. Cada imagem traz `bboxes`, `labels` (um rótulo por mão), `user_id`, `hand_landmarks` e `meta` (idade, gênero e etnia estimados). Só no `test` há entre 770 e 1.900 pessoas por classe.
- ⚠️ **Os landmarks da HaGRID são 2D (x, y), sem z.** O classificador usa então **só x e y** (42 features) nas duas fontes. A profundidade, usada no app para segurar objetos, vem do tamanho aparente da mão e não passa pelo classificador.
- **Cobertura:** de 90% a 100% das mãos têm os 21 pontos na maioria das classes; `timeout`, `hand_heart2`, `holy` e `xsign` ficam entre 49% e 60% (gestos com duas mãos). As mãos sem pontos são descartadas.
- **Mapeamento de classes, escolhido com base nos dados.** Distâncias medianas no split `test`, divididas pelo tamanho da mão:

| Classe HaGRID | Polegar–indicador | Pulso–ponta do indicador | Pulso–ponta do médio | → Nossa classe |
|---|---|---|---|---|
| `grip` | **0,19** | 1,51 | 1,52 | `PINCA` |
| `ok` | **0,16** | 1,29 | 1,98 | `PINCA` |
| `fist` | 0,43 | 1,00 | 0,79 | `PUNHO` |
| `palm`, `stop` | 0,84–1,22 | 1,86–1,90 | 1,93–1,95 | `ABERTA` |
| `one` | 1,07 | **2,07** | **0,76** | `APONTAR` |
| `no_gesture` + amostra de `like`, `peace`, `call`, `rock`, `three`... | — | — | — | `OUTRO` |

  Observações:
  - `point` parece não ser o "apontar" clássico (o dedo médio está esticado: 1,71) e foi deixado de fora até ser conferido visualmente.
  - `grabbing` é uma garra semiaberta (dedos a cerca de 1,5), diferente do punho, e vai para `OUTRO`.
  - `xsign` também tem polegar e indicador juntos (0,20), mas é um gesto de duas mãos e foi descartado.
- **Limitação esperada:** as fotos da HaGRID são de **câmera frontal**, com a pessoa a 0,5–4 m mostrando a palma.
  - O **modo PC** (webcam frontal) fica **próximo** desse domínio.
  - O **modo Cardboard** (câmera traseira, primeira pessoa, 20–50 cm, vendo o **dorso** da mão) fica **distante**.
  - Por isso a coleta própria é necessária nos dois cenários. Medir a diferença é um dos experimentos centrais.

## Fonte 2: coleta própria (primeira pessoa)

- **Como:** uma página de coleta dentro do próprio app (rota `/coleta`), que funciona com a **webcam do PC** e com o **celular no Cardboard**. Cada gravação registra a origem na coluna `dominio` (`pc` ou `cardboard`). Com o celular no Cardboard ou na mão, você escolhe o gesto, segura um botão e o app grava só os landmarks em CSV, **sem salvar imagens**.
- **Quem:** 5 a 8 voluntários, com um ID anônimo cada (`p01`, `p02`...) e consentimento por escrito.
- **Quanto:** cerca de 20 s por gesto por pessoa, variando a distância, o ângulo, a mão (direita e esquerda) e a iluminação. Isso dá cerca de 3 mil amostras por pessoa, com cerca de 2 minutos de esforço.
- **Bônus:** a mesma página registra a **latência** do MediaPipe e do classificador no celular.

## Variáveis (um CSV por fonte)

| Coluna | Descrição |
|---|---|
| `fonte` | `hagrid` ou `propria` |
| `dominio` | `frontal` (HaGRID), `pc` ou `cardboard` |
| `pessoa_id` | `user_id` da HaGRID ou ID anônimo da coleta |
| `amostra_id` | Imagem (HaGRID) ou instante da gravação (coleta) |
| `gesto` | Uma das 5 classes |
| `mao` | `Left` ou `Right` |
| `x0, y0 … x20, y20` | 42 coordenadas brutas dos 21 pontos (2D, como na HaGRID). Na coleta própria, o z também é guardado (`z0..z20`) para análises extras. |
| `largura`, `altura` | Tamanho do quadro, para corrigir a proporção |
| `idade`, `genero`, `etnia` | Só HaGRID: metadados para a análise de viés |

## Pré-processamento

O código vem do projeto anterior, onde já foi testado:

1. Descartar as amostras sem mão ou com mão cortada.
2. **Proporção:** converter x e y para a mesma escala.
3. **Translação:** o pulso vira a origem.
4. **Escala:** dividir pelo tamanho da mão (distância do pulso à base do dedo médio).
5. **Lateralidade:** espelhar as mãos esquerdas.
6. **Rotação no plano (a testar):** alinhar o eixo pulso → dedo médio. Na câmera traseira a mão aparece em ângulos muito variados.
7. **Balanceamento:** subamostrar a HaGRID por classe. Não faz sentido usar centenas de milhares de amostras de um gesto só.

## Divisão treino/teste

- **Sempre por pessoa** (`GroupKFold` por `pessoa_id`). Dois quadros da mesma pessoa nunca ficam um no treino e outro no teste.
- Experimentos planejados:

| # | Treino | Teste | Pergunta |
|---|---|---|---|
| E1 | HaGRID | HaGRID (outras pessoas) | O modelo aprende os gestos? |
| E2a | HaGRID | Coleta própria **PC** | Domínio próximo: quanto cai? |
| E2b | HaGRID | Coleta própria **Cardboard** | Domínio distante: quanto cai? |
| E3 | Coleta própria | Coleta própria (por pessoa; com 1 pessoa, por sessão) | Poucos dados do domínio certo bastam? |
| E4 | HaGRID + própria | Coleta própria (por pessoa) | Combinar ajuda? |
| E5 | Divisão aleatória × por pessoa | — | Mostrar o vazamento |

## Estatísticas

**HaGRIDv2 (CSV derivado):** 40.456 mãos de 11.343 pessoas.

| Divisão | ABERTA | PUNHO | PINCA | APONTAR | OUTRO |
|---|---|---|---|---|---|
| train | 6.000 | 3.000 | 6.000 | 3.000 | 7.458 |
| val | 1.200 | 600 | 1.200 | 600 | 1.351 |
| test | 2.400 | 1.200 | 2.400 | 1.200 | 2.847 |

- **Nenhuma pessoa** aparece em mais de uma divisão.
- **Demografia estimada:** 89% brancas, 4% asiáticas, 4% negras e 3% indianas; 54% mulheres. Os rótulos são automáticos da HaGRID.
- **Mãos por pessoa:** mediana de 1. Por isso o E5 (vazamento) quase não aparece na HaGRID e só vai aparecer na coleta própria, que tem centenas de quadros por pessoa.
- **Checagem visual** ([results/rotulos_esqueletos.png](../results/rotulos_esqueletos.png)):
  - `palm`, `stop`, `fist`, `grip`, `ok` e `one` correspondem ao gesto esperado;
  - há algum ruído (ex.: uma `ok` com a mão deformada);
  - `point` é o indicador apontando **para o lado**, com a mão girada. Ficou fora do mapeamento e poderia entrar em `APONTAR` para dar mais robustez à rotação (melhoria futura).

**Coleta própria:** 13.163 quadros de 1 pessoa (p01), webcam do PC, 2 sessões (`propria_p01_pc.csv` e `propria_p01_pc_sessao2.csv`), as duas mãos.

| Gesto | ABERTA | PUNHO | PINCA | APONTAR | OUTRO |
|---|---|---|---|---|---|
| Sessão 1 | 427 | 405 | 1.681 | 383 | 323 |
| Sessão 2 | 2.523 | 2.556 | 2.530 | 1.607 | 728 |
| Celular (1 sessão, 26 gravações) | 2.042 | 1.463 | 2.144 | 2.072 | 696 |

A coleta no **celular** (`propria_p01_cardboard_20261201-1844.csv`, câmera traseira em primeira pessoa) tem uma sessão só: E3 e E4 validam **por gravação**. Resultado no [README](../README.md): E2 0,72 → E4 0,95.

Com uma pessoa só, E3 e E4 validam **por sessão** em vez de por pessoa. Resultados no [README](../README.md#e2e4-coleta-própria-1-pessoa-2-sessões-webcam-do-pc): E2 0,76 → E4 0,91 (F1-macro); E5 aleatório 0,995 mostra o vazamento.
