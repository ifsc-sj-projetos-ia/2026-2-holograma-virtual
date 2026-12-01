"""Treina e avalia os classificadores de gesto e exporta o MLP para o app web.

Experimento E1 (docs/02_dados.md): treino no split `train` da HaGRID e teste no split
`test`, que tem PESSOAS DIFERENTES (a HaGRID divide por user_id; conferido abaixo).

Uso:
    python -m holograma.treino                 # avalia regra, kNN, RF, MLP e exporta o MLP
    python -m holograma.treino --sem-aumento   # ablação: sem aumento de dados
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd

from .constantes import COLUNAS_XY, CSV_HAGRID, GESTOS, MODELO_WEB, PASTA_RESULTADOS, SEMENTE
from .normalizacao import VERSAO_FEATURES, aumentar, features2d

LIMIAR_PINCA, LIMIAR_ESTICADO = 0.35, 1.5  # iguais a web/lib/regras.ts


def carregar(caminho: Path = CSV_HAGRID) -> pd.DataFrame:
    return pd.read_csv(caminho, dtype={"pessoa_id": str})


def pontos(df: pd.DataFrame) -> np.ndarray:
    return df[COLUNAS_XY].to_numpy(np.float64).reshape(-1, 21, 2)


def montar(df: pd.DataFrame, aumento: bool, rng: np.random.Generator, com_grupos: bool = False):
    """Features e rótulos (e, opcionalmente, a pessoa de cada linha, alinhada).

    A HaGRID não informa o tamanho das imagens: usamos 1x1 e o aumento de dados
    (esticamento aleatório) torna o modelo insensível à proporção.
    Linhas sem `pessoa_id` viram um grupo próprio cada (nunca se misturam com outras pessoas).
    """
    p = pontos(df)
    y = df["gesto"].map(GESTOS.index).to_numpy()
    ids = df["pessoa_id"].astype(object).to_numpy(copy=True)
    sem_id = pd.isna(ids)
    ids[sem_id] = [f"sem_id_{i}" for i in np.flatnonzero(sem_id)]
    if aumento:
        n = len(p)
        p = aumentar(p, rng, copias=2)
        y = np.tile(y, len(p) // n)
        ids = np.tile(ids, len(p) // n)
    X = features2d(p)
    ok = ~np.isnan(X).any(axis=1)
    return (X[ok], y[ok], ids[ok]) if com_grupos else (X[ok], y[ok])


def montar_propria(df: pd.DataFrame, aumento: bool, rng: np.random.Generator):
    """Coleta própria (CSVs da página /coleta): aqui a proporção da câmera é conhecida.

    Os pontos são levados para a mesma escala dos da HaGRID (x multiplicado por
    largura/altura) antes do aumento de dados, para os dois conjuntos se misturarem.
    """
    p = pontos(df).copy()
    p[:, :, 0] *= (df["largura"].to_numpy(float) / df["altura"].to_numpy(float))[:, None]
    y = df["gesto"].map(GESTOS.index).to_numpy()
    if aumento:
        n = len(p)
        p = aumentar(p, rng, copias=2)
        y = np.tile(y, len(p) // n)
    X = features2d(p)
    ok = ~np.isnan(X).any(axis=1)
    return X[ok], y[ok]


# ---------------------------------------------------------------- modelos

def prever_regra(X: np.ndarray) -> np.ndarray:
    """Baseline sem aprendizado: mesma lógica de web/lib/regras.ts."""
    p = X.reshape(-1, 21, 2)
    dist = lambda a, b: np.linalg.norm(p[:, a] - p[:, b], axis=1)  # noqa: E731
    pinca = dist(4, 8)
    esticados = np.stack([dist(0, t) > LIMIAR_ESTICADO for t in (8, 12, 16, 20)], axis=1)
    n = esticados.sum(axis=1)
    g = np.full(len(X), GESTOS.index("OUTRO"))
    g[(n == 1) & esticados[:, 0]] = GESTOS.index("APONTAR")
    g[n == 4] = GESTOS.index("ABERTA")
    g[n == 0] = GESTOS.index("PUNHO")
    g[pinca < LIMIAR_PINCA] = GESTOS.index("PINCA")
    return g


def criar(nome: str):
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.neighbors import KNeighborsClassifier
    from sklearn.neural_network import MLPClassifier
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler

    if nome == "knn":
        return make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=7))
    if nome == "rf":
        return RandomForestClassifier(n_estimators=200, n_jobs=4, random_state=SEMENTE)
    if nome == "mlp":
        return make_pipeline(StandardScaler(), MLPClassifier(
            hidden_layer_sizes=(64, 32), max_iter=300, early_stopping=True, random_state=SEMENTE))
    raise ValueError(nome)


def metricas(y, pred) -> dict:
    from sklearn.metrics import accuracy_score, f1_score

    return {
        "acuracia": float(accuracy_score(y, pred)),
        "f1_macro": float(f1_score(y, pred, average="macro")),
        "f1_por_gesto": dict(zip(GESTOS, map(float, f1_score(y, pred, average=None, labels=range(len(GESTOS)))))),
    }


def figura_confusao(y, pred, titulo: str, caminho: Path) -> None:
    # Sem forçar backend: em terminal sem tela o matplotlib já usa Agg; no notebook, inline.
    import matplotlib.pyplot as plt
    from sklearn.metrics import ConfusionMatrixDisplay

    fig, ax = plt.subplots(figsize=(6, 5))
    ConfusionMatrixDisplay.from_predictions(y, pred, labels=range(len(GESTOS)), display_labels=GESTOS,
                                            normalize="true", values_format=".2f", cmap="Blues",
                                            colorbar=False, ax=ax)
    ax.set_title(titulo)
    ax.set_xlabel("Previsto")
    ax.set_ylabel("Verdadeiro")
    fig.tight_layout()
    caminho.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(caminho, dpi=120)
    plt.close(fig)


# ---------------------------------------------------------------- exportação

def exportar_mlp(pipeline, caminho: Path, metricas_teste: dict) -> dict:
    """Pesos do MLP do scikit-learn → JSON lido por web/lib/mlp.ts."""
    scaler, mlp = pipeline.named_steps["standardscaler"], pipeline.named_steps["mlpclassifier"]
    classes = [GESTOS[c] for c in mlp.classes_]
    n = len(mlp.coefs_)
    modelo = {
        "versao_features": VERSAO_FEATURES,
        "classes": classes,
        "media": scaler.mean_.round(7).tolist(),
        "escala": scaler.scale_.round(7).tolist(),
        "camadas": [
            {"pesos": W.round(7).tolist(), "vies": b.round(7).tolist(),
             "ativacao": "softmax" if i == n - 1 else "relu"}
            for i, (W, b) in enumerate(zip(mlp.coefs_, mlp.intercepts_))
        ],
        "metricas": {"acuracia_teste": round(metricas_teste["acuracia"], 4),
                     "f1_macro_teste": round(metricas_teste["f1_macro"], 4)},
    }
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(json.dumps(modelo, separators=(",", ":")))
    return modelo


def gravar_paridade(pipeline, df_teste: pd.DataFrame, caminho: Path, n: int = 20) -> None:
    """Exemplos para o teste de paridade Python × TypeScript (web/lib/__tests__)."""
    amostra = df_teste.head(n)
    p = pontos(amostra)
    X = features2d(p, 640, 480)
    proba = pipeline.predict_proba(X)
    casos = [{"pontos": p[i].round(6).tolist(), "largura": 640, "altura": 480,
              "features": X[i].tolist(), "probabilidades": proba[i].tolist()} for i in range(len(p))]
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(json.dumps({"versao_features": VERSAO_FEATURES, "casos": casos}))


# ---------------------------------------------------------------- principal

def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--sem-aumento", action="store_true")
    parser.add_argument("--nao-exportar", action="store_true")
    parser.add_argument("--incluir-propria", action="store_true",
                        help="soma a coleta própria (data/landmarks/propria_*.csv) ao treino (E4)")
    args = parser.parse_args(argv)
    rng = np.random.default_rng(SEMENTE)

    df = carregar()
    treino, teste = df[df["divisao"] == "train"], df[df["divisao"] == "test"]
    comuns = set(treino["pessoa_id"]) & set(teste["pessoa_id"])
    print(f"Treino: {len(treino)} mãos de {treino['pessoa_id'].nunique()} pessoas | "
          f"Teste: {len(teste)} mãos de {teste['pessoa_id'].nunique()} pessoas | "
          f"pessoas em comum: {len(comuns)}")

    aumento = not args.sem_aumento
    X_tr, y_tr = montar(treino, aumento, rng)
    X_te, y_te = montar(teste, False, rng)
    sufixo = "aumento" if aumento else "sem_aumento"
    n_propria = 0
    if args.incluir_propria:
        from .coleta import carregar_propria

        propria = carregar_propria()
        if propria.empty:
            print("Aviso: --incluir-propria sem CSVs em data/landmarks/propria_*.csv; treinando só com a HaGRID.")
        else:
            X_p, y_p = montar_propria(propria, aumento, rng)
            X_tr, y_tr = np.vstack([X_tr, X_p]), np.concatenate([y_tr, y_p])
            n_propria = int(propria["pessoa_id"].nunique())
            sufixo += "_com_propria"
            print(f"+ coleta própria: {len(propria)} mãos de {n_propria} pessoa(s)")
    print(f"Features de treino: {X_tr.shape} (aumento de dados: {'sim' if aumento else 'não'})")

    resultados = {"experimento": "E1_hagrid_train_para_test", "aumento": aumento, "pessoas_coleta_propria": n_propria,
                  "n_treino": int(len(y_tr)), "n_teste": int(len(y_te)), "modelos": {}}
    pred_regra = prever_regra(X_te)
    resultados["modelos"]["regra"] = metricas(y_te, pred_regra)
    print(f"  regra  acc={resultados['modelos']['regra']['acuracia']:.3f} "
          f"F1={resultados['modelos']['regra']['f1_macro']:.3f}")
    figura_confusao(y_te, pred_regra, "Regras (baseline)", PASTA_RESULTADOS / "e1_confusao_regra.png")

    treinados = {}
    for nome in ("knn", "rf", "mlp"):
        inicio = time.perf_counter()
        modelo = criar(nome).fit(X_tr, y_tr)
        t_treino = time.perf_counter() - inicio
        inicio = time.perf_counter()
        pred = modelo.predict(X_te)
        ms = (time.perf_counter() - inicio) / len(X_te) * 1000
        m = metricas(y_te, pred) | {"segundos_treino": round(t_treino, 1), "ms_por_amostra_python": round(ms, 4)}
        resultados["modelos"][nome] = m
        treinados[nome] = (modelo, pred)
        print(f"  {nome:5s}  acc={m['acuracia']:.3f} F1={m['f1_macro']:.3f}  (treino {t_treino:.1f}s)")

    modelo_mlp, pred_mlp = treinados["mlp"]
    figura_confusao(y_te, pred_mlp, f"MLP · F1-macro {resultados['modelos']['mlp']['f1_macro']:.3f}",
                    PASTA_RESULTADOS / f"e1_confusao_mlp_{sufixo}.png")

    # Viés: acurácia do MLP por grupo demográfico estimado (rótulos automáticos da HaGRID).
    vies = {}
    acertos = pred_mlp == y_te
    teste_ok = teste.iloc[np.flatnonzero(~np.isnan(features2d(pontos(teste))).any(axis=1))]
    for col in ("etnia", "genero"):
        grupos = teste_ok[col].fillna("desconhecido").to_numpy()
        vies[col] = {g: {"acuracia": float(acertos[grupos == g].mean()), "n": int((grupos == g).sum())}
                     for g in np.unique(grupos)}
    resultados["vies_mlp"] = vies

    PASTA_RESULTADOS.mkdir(parents=True, exist_ok=True)
    (PASTA_RESULTADOS / f"e1_{sufixo}.json").write_text(json.dumps(resultados, indent=2, ensure_ascii=False))

    tabela = pd.DataFrame({k: {"acuracia": v["acuracia"], "f1_macro": v["f1_macro"]}
                           for k, v in resultados["modelos"].items()}).T.round(3)
    print("\n" + tabela.to_string())
    print("\nAcurácia do MLP por etnia estimada:",
          {g: f"{v['acuracia']:.3f} (n={v['n']})" for g, v in vies["etnia"].items()})

    if not args.nao_exportar and aumento:
        exportar_mlp(modelo_mlp, MODELO_WEB, resultados["modelos"]["mlp"])
        gravar_paridade(modelo_mlp, teste, MODELO_WEB.parents[1] / "lib" / "__tests__" / "paridade.json")
        print(f"\nMLP exportado → {MODELO_WEB} ({MODELO_WEB.stat().st_size / 1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
