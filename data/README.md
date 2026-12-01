# Dados

Só **landmarks** (números) são versionados. Imagens e vídeos nunca entram no repositório.

```
data/
├── external/hagrid/     # downloads originais da HaGRIDv2 (ignorados pelo git)
├── raw/                 # coletas brutas (ignorado pelo git)
└── landmarks/           # CSVs derivados e versionados
```

## HaGRIDv2: anotações com landmarks

- **Origem:** Kapitanov, A. et al. *HaGRIDv2: 1M Images for Static and Dynamic Hand Gesture Recognition*. <https://github.com/hukenovs/hagrid> · <https://arxiv.org/abs/2412.01508>
- **Arquivo usado:** `annotations_with_landmarks/annotations.zip` (719 MB), baixado do link oficial que consta no README da HaGRID. Fica em `data/external/hagrid/` e não é versionado. **Nenhuma imagem é baixada.**
- **Licença:** *"Public license with attribution and conditions reserved"*, uma licença própria baseada na CC BY-SA 4.0 (**não é** uma licença Creative Commons). Cópia em `data/external/hagrid/licenca_en_us.pdf`. Na prática:
  - é permitido reproduzir, distribuir e criar material derivado, inclusive comercialmente;
  - é obrigatório **atribuir** os autores, dar o link da base e da licença, e **indicar as mudanças feitas**;
  - o material derivado precisa sair sob a **mesma licença ou uma compatível com BY-SA** (*share-alike*).
- **Consequência para este repositório:** o CSV derivado (`landmarks/hagrid_*.csv`, um subconjunto com classes remapeadas) é distribuído sob **CC BY-SA 4.0**, com esta atribuição. O código continua MIT.
- **Mudanças feitas:** seleção de classes, remapeamento para as 5 classes do projeto, subamostragem balanceada e conversão para CSV. A normalização é aplicada só no treino.

### `landmarks/hagrid_gestos.csv`

Gerado por `python -m holograma.hagrid`: 40.456 mãos de 11.343 pessoas, divisões `train`/`val`/`test` originais (por `user_id`), até 3.000 mãos por classe da HaGRID no treino. Colunas: `fonte`, `dominio`, `divisao`, `pessoa_id`, `amostra_id`, `classe_original`, `gesto`, `idade`, `genero`, `etnia`, `x0, y0 … x20, y20`. **Licença: CC BY-SA 4.0** (derivado da HaGRIDv2, veja acima).

## Coleta própria

Feita pela página **`/coleta`** do app: ID anônimo, consentimento obrigatório, 10 s por gravação, só as coordenadas da mão. O CSV baixado vai para `data/landmarks/propria_<id>_<pc|cardboard>.csv`.

**Protocolo por pessoa (cerca de 2 min por domínio):** grave cada um dos 5 gestos ao menos uma vez e mexa a mão durante a gravação:
- perto e longe da câmera;
- **vista de frente e vista de cima**;
- **girando o pulso** (como uma maçaneta).

Essas são justamente as posições que a HaGRID (fotos de frente, a distância) cobre mal.

**Uso:**
- `python -m holograma.experimentos` mede E2–E4 e o E5;
- `python -m holograma.treino --incluir-propria` treina o MLP com a HaGRID **mais** a coleta e exporta o modelo para o app.
