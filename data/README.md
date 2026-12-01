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

_A definir na Semana 2, com protocolo, consentimento e IDs anônimos (veja [docs/02_dados.md](../docs/02_dados.md))._
