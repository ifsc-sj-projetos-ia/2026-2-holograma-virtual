# Holograma Virtual

Dois modos: **PC com webcam** (cenário virtual) e realidade aumentada com **Cardboard + celular Android**. No Cardboard, você enxerga a sala pela câmera do celular, objetos 3D simples flutuam na sua frente, e você os **segura, gira, arremessa e redimensiona (pinça com as duas mãos) com as próprias mãos**. Um modelo treinado reconhece o gesto da mão (aberta, punho, pinça, apontar) a partir dos 21 pontos detectados pelo MediaPipe.

> Projeto da disciplina **ICD (Introdução à Ciência de Dados)**, ADS, IFSC Campus São José, semestre 2026-2.

## Problema e motivação

_A completar._ Rascunho em [docs/01_escopo_requisitos.md](docs/01_escopo_requisitos.md).

## Dados

_A completar._ Plano em [docs/02_dados.md](docs/02_dados.md): uma base pública de gestos (HaGRIDv2, com landmarks já extraídos) e uma coleta própria em primeira pessoa, com a câmera traseira do celular.

## Modelo e resultados

O classificador recebe as 42 coordenadas normalizadas da mão (x, y dos 21 pontos) e devolve um de 5 gestos: `ABERTA`, `PUNHO`, `PINCA`, `APONTAR` ou `OUTRO`.

### E1: HaGRID, treino → teste com pessoas diferentes

Treino com 25.458 mãos de 8.433 pessoas; teste com 10.047 mãos de **2.081 outras pessoas** (nenhuma em comum).

| Modelo | Acurácia | F1-macro |
|---|---|---|
| Regras (baseline, sem aprendizado) | 0,766 | 0,763 |
| kNN | 0,988 | 0,987 |
| Random Forest | 0,986 | 0,985 |
| **MLP (usado no app)** | **0,989** | **0,988** |

<sub>Arquivos em [results/](results/). Sem aumento de dados, o MLP fica em 0,987: dentro da HaGRID o aumento quase não muda nada. Ele existe para outras câmeras e proporções de imagem, o que será medido com a coleta própria (E2).</sub>

- **Viés:** a acurácia do MLP é parecida entre os grupos de etnia estimados pela HaGRID (de 0,989 a 0,994), mas **86% das mãos do teste são de pessoas classificadas como brancas**. Os grupos menores têm de 169 a 445 mãos, então a estimativa é menos precisa. Os rótulos de etnia são automáticos. Detalhes em [docs/03_etica_limitacoes.md](docs/03_etica_limitacoes.md).
- **Ainda falta:** medir o desempenho na **webcam (PC)** e no **Cardboard** (experimentos E2–E4) com a coleta própria.

## Instruções de execução

### App web (modo PC)

```bash
cd web
npm install            # também copia o runtime do MediaPipe para public/
npm run dev            # abra http://localhost:3000/pc
npm test               # testes (interação, física, gestos, paridade com o Python)
```

Clique em **Iniciar câmera**, escolha a webcam e permita o acesso. Gestos: ✊ ou 🤏 perto de um objeto **segura**; girar o pulso **gira**; abrir a mão em movimento **arremessa**; 🤏 com as duas mãos e afastar **redimensiona**; ☝️ parado por 2 s **reinicia**. O painel mostra o FPS, o gesto de cada mão e permite alternar entre **MLP** e **regras**.

### Treino (Python 3.11)

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt && pip install -e .
python -m holograma.hagrid     # anotações da HaGRIDv2 → data/landmarks/hagrid_gestos.csv
python -m holograma.treino     # avalia regra/kNN/RF/MLP e exporta web/public/modelo_gestos.json
python -m pytest               # testes
```

Para o `holograma.hagrid`, baixe antes o `annotations.zip` da HaGRIDv2 para `data/external/hagrid/` (veja [data/README.md](data/README.md)). O CSV derivado já está versionado, então o treino roda sem esse download.

## Documentação

| Arquivo | Conteúdo |
|---|---|
| [docs/01_escopo_requisitos.md](docs/01_escopo_requisitos.md) | Problema, escopo, requisitos funcionais e não funcionais |
| [docs/02_dados.md](docs/02_dados.md) | Fontes de dados, coleta, pré-processamento e divisão |
| [docs/03_etica_limitacoes.md](docs/03_etica_limitacoes.md) | Vieses, privacidade, segurança e limitações |
| [docs/04_arquitetura_stack.md](docs/04_arquitetura_stack.md) | O que será construído e a stack de tecnologias |
| [docs/05_plano_execucao.md](docs/05_plano_execucao.md) | Plano de 4 semanas com checklists |

## Licença

Código: [MIT](LICENSE). Os dados derivados da HaGRIDv2 seguem a licença da base original (variante de CC BY-SA 4.0).
