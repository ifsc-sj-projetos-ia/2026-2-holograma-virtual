"""Experimentos complementares ao E1 (ver docs/02_dados.md).

    python -m holograma.experimentos            # roda tudo o que os dados disponíveis permitem

- rotulos   figura com esqueletos de cada classe da HaGRID (checagem visual do mapeamento)
- e5        vazamento: divisão aleatória × por pessoa (HaGRID)
- proporcao robustez do MLP a imagens 16:9, 9:16 e 4:3
- ajuste    ajuste de hiperparâmetros do MLP com GroupKFold por pessoa
- e2/e3/e4  com a coleta própria (data/landmarks/propria_*.csv); pulados se não houver dados
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd

from .coleta import carregar_propria
from .constantes import GESTOS, PASTA_RESULTADOS, SEMENTE
from .normalizacao import features2d
from .treino import carregar, criar, figura_confusao, metricas, montar, pontos

LIGACOES = [(0, 1), (1, 2), (2, 3), (3, 4), (0, 5), (5, 6), (6, 7), (7, 8), (5, 9), (9, 10), (10, 11), (11, 12),
            (9, 13), (13, 14), (14, 15), (15, 16), (13, 17), (0, 17), (17, 18), (18, 19), (19, 20)]


def _plt():
    # Sem forçar backend: em terminal sem tela o matplotlib já usa Agg; no notebook, inline.
    import matplotlib.pyplot as plt

    return plt


# ---------------------------------------------------------------- checagem visual

def figura_rotulos(df: pd.DataFrame, caminho: Path, por_classe: int = 4) -> None:
    """Esqueleto mediano + exemplos de cada classe original da HaGRID usada no projeto."""
    plt = _plt()
    rng = np.random.default_rng(SEMENTE)
    classes = ["palm", "stop", "fist", "grip", "ok", "one"]
    fig, axs = plt.subplots(len(classes), por_classe + 1, figsize=(2 * (por_classe + 1), 2 * len(classes)))
    for r, c in enumerate(classes):
        sub = df[df["classe_original"] == c]
        P = features2d(pontos(sub)).reshape(-1, 21, 2)
        exemplos = [np.nanmedian(P, axis=0)] + [P[i] for i in rng.choice(len(P), por_classe, replace=False)]
        for k, p in enumerate(exemplos):
            ax = axs[r, k]
            for a, b in LIGACOES:
                ax.plot([p[a, 0], p[b, 0]], [-p[a, 1], -p[b, 1]], "-", c="tab:blue", lw=1.5)
            ax.plot(p[[4, 8], 0], -p[[4, 8], 1], "o", c="red", ms=4)
            ax.set_aspect("equal")
            ax.axis("off")
            ax.set_title(f"{c} → {sub['gesto'].iloc[0]}" if k == 0 else c, fontsize=8)
    fig.suptitle("Mediana (1ª coluna) e exemplos por classe — pontos vermelhos: pontas do polegar e do indicador")
    fig.tight_layout()
    fig.savefig(caminho, dpi=90)
    plt.close(fig)


# ---------------------------------------------------------------- E5 e robustez

def e5_vazamento(df: pd.DataFrame, n_max: int = 15000) -> dict:
    """Mesmo modelo, duas formas de dividir: aleatória (pessoas misturadas) × por pessoa."""
    from sklearn.model_selection import GroupKFold, KFold, cross_val_predict

    treino = df[df["divisao"] == "train"]
    treino = treino.sample(min(n_max, len(treino)), random_state=SEMENTE)
    X, y, grupos = montar(treino, False, np.random.default_rng(SEMENTE), com_grupos=True)
    res = {}
    for nome, cv in (("aleatoria", KFold(5, shuffle=True, random_state=SEMENTE)), ("por_pessoa", GroupKFold(5))):
        pred = cross_val_predict(criar("knn"), X, y, cv=cv, groups=grupos if nome == "por_pessoa" else None)
        res[nome] = metricas(y, pred)
    res["mãos_por_pessoa_mediana"] = float(treino.groupby("pessoa_id").size().median())
    return res


def robustez_proporcao(modelo, df_teste: pd.DataFrame) -> dict:
    """A HaGRID não informa o tamanho das imagens; o app usa a proporção real da câmera."""
    p = pontos(df_teste)
    y = df_teste["gesto"].map(GESTOS.index).to_numpy()
    res = {}
    for nome, (w, h) in {"1:1 (como no treino)": (1, 1), "16:9": (16, 9), "9:16": (9, 16), "4:3": (4, 3)}.items():
        X = features2d(p, w, h)
        ok = ~np.isnan(X).any(axis=1)
        res[nome] = metricas(y[ok], modelo.predict(X[ok]))["f1_macro"]
    return res


def ajuste_mlp(df: pd.DataFrame, n_max: int = 12000) -> dict:
    """GridSearch pequeno, validação cruzada agrupada por pessoa (no split de treino)."""
    from sklearn.model_selection import GridSearchCV, GroupKFold

    treino = df[df["divisao"] == "train"].sample(frac=1, random_state=SEMENTE).head(n_max)
    X, y, grupos = montar(treino, False, np.random.default_rng(SEMENTE), com_grupos=True)
    grade = {
        "mlpclassifier__hidden_layer_sizes": [(32,), (64, 32), (128, 64)],
        "mlpclassifier__alpha": [1e-4, 1e-3],
    }
    busca = GridSearchCV(criar("mlp"), grade, scoring="f1_macro", cv=GroupKFold(3), n_jobs=4)
    busca.fit(X, y, groups=grupos)
    tabela = [{"camadas": str(p["mlpclassifier__hidden_layer_sizes"]), "alpha": p["mlpclassifier__alpha"],
               "f1_macro": float(s)} for p, s in zip(busca.cv_results_["params"], busca.cv_results_["mean_test_score"])]
    return {"melhor": {"camadas": str(busca.best_params_["mlpclassifier__hidden_layer_sizes"]),
                       "alpha": busca.best_params_["mlpclassifier__alpha"], "f1_macro": float(busca.best_score_)},
            "grade": sorted(tabela, key=lambda r: -r["f1_macro"])}


# ---------------------------------------------------------------- coleta própria

def experimentos_proprios(hagrid: pd.DataFrame, propria: pd.DataFrame, pasta: Path) -> dict:
    """E2 (HaGRID → própria, por domínio), E3 (só própria, por pessoa) e E4 (HaGRID + própria)."""
    from sklearn.model_selection import GroupKFold

    rng = np.random.default_rng(SEMENTE)
    res: dict = {"pessoas": int(propria["pessoa_id"].nunique()), "amostras": int(len(propria))}
    X_h, y_h = montar(hagrid[hagrid["divisao"] == "train"], True, rng)
    modelo_h = criar("mlp").fit(X_h, y_h)

    def xy(df):
        X = features2d(pontos(df), df["largura"].to_numpy(float), df["altura"].to_numpy(float))
        ok = ~np.isnan(X).any(axis=1)
        return X[ok], df["gesto"].map(GESTOS.index).to_numpy()[ok], df["pessoa_id"].to_numpy()[ok]

    for dominio, grupo in propria.groupby("dominio"):
        X, y, g = xy(grupo)
        pred = modelo_h.predict(X)
        res[f"E2_{dominio}"] = metricas(y, pred)
        figura_confusao(y, pred, f"E2 HaGRID → própria ({dominio})", pasta / f"e2_confusao_{dominio}.png")
        n = len(np.unique(g))
        if n < 2 and "sessao" in grupo:
            # Uma pessoa só: valida por sessão (treina numa gravação, testa noutra). Mede
            # personalização para essa pessoa, não generalização para pessoas novas.
            g = xy(grupo.assign(pessoa_id=grupo["sessao"]))[2]
            n = len(np.unique(g))
            res[f"validacao_{dominio}"] = "por sessão (1 pessoa)" if n >= 2 else "por pessoa"
        else:
            res[f"validacao_{dominio}"] = "por pessoa"
        if n >= 2:
            p3, p4 = np.empty_like(y), np.empty_like(y)
            for tr, te in GroupKFold(min(5, n)).split(X, y, g):
                p3[te] = criar("mlp").fit(X[tr], y[tr]).predict(X[te])
                p4[te] = criar("mlp").fit(np.vstack([X_h, X[tr]]), np.concatenate([y_h, y[tr]])).predict(X[te])
            res[f"E3_{dominio}"] = metricas(y, p3)
            res[f"E4_{dominio}"] = metricas(y, p4)
            # E5 na coleta própria: centenas de quadros quase iguais por pessoa → aqui o
            # vazamento da divisão aleatória aparece (na HaGRID cada pessoa tem ~1 mão).
            from sklearn.model_selection import KFold, cross_val_predict
            p5 = cross_val_predict(criar("mlp"), X, y, cv=KFold(5, shuffle=True, random_state=SEMENTE))
            res[f"E5_{dominio}_aleatoria"] = metricas(y, p5)
        else:
            res[f"E3_{dominio}"] = res[f"E4_{dominio}"] = "precisa de ≥ 2 pessoas ou sessões"
    return res


# ---------------------------------------------------------------- principal

def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--rapido", action="store_true", help="pula o ajuste de hiperparâmetros")
    parser.add_argument("--saida", type=Path, default=PASTA_RESULTADOS)
    args = parser.parse_args(argv)
    args.saida.mkdir(parents=True, exist_ok=True)

    df = carregar()
    resultados: dict = {}

    figura_rotulos(df, args.saida / "rotulos_esqueletos.png")
    print("✓ figura dos rótulos")

    resultados["E5_vazamento"] = r = e5_vazamento(df)
    print(f"✓ E5: aleatória F1={r['aleatoria']['f1_macro']:.3f} × por pessoa F1={r['por_pessoa']['f1_macro']:.3f}"
          f" (mediana de {r['mãos_por_pessoa_mediana']:.0f} mãos por pessoa)")

    rng = np.random.default_rng(SEMENTE)
    X, y = montar(df[df["divisao"] == "train"], True, rng)
    modelo = criar("mlp").fit(X, y)
    resultados["proporcao"] = r = robustez_proporcao(modelo, df[df["divisao"] == "test"])
    print("✓ proporção:", {k: round(v, 3) for k, v in r.items()})

    if not args.rapido:
        resultados["ajuste_mlp"] = r = ajuste_mlp(df)
        print(f"✓ ajuste: melhor {r['melhor']}")

    propria = carregar_propria()
    if propria.empty:
        resultados["coleta_propria"] = "sem dados em data/landmarks/propria_*.csv (E2–E4 pulados)"
        print("• E2–E4 pulados: nenhum CSV da coleta própria ainda")
    else:
        resultados["coleta_propria"] = r = experimentos_proprios(df, propria, args.saida)
        print("✓ E2–E4:", {k: (round(v["f1_macro"], 3) if isinstance(v, dict) else v) for k, v in r.items()})

    (args.saida / "experimentos.json").write_text(json.dumps(resultados, indent=2, ensure_ascii=False))
    print(f"-> {args.saida / 'experimentos.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
