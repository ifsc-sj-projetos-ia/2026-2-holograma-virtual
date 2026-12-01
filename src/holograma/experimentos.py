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
from .treino import carregar, criar, figura_confusao, metricas, montar, montar_propria, pontos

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

def figura_e2_e4(y: np.ndarray, pred_e2: np.ndarray, pred_e4: np.ndarray, titulo: str, caminho: Path) -> None:
    """Recall por gesto: só HaGRID (E2) × HaGRID + coleta própria de outro grupo (E4)."""
    from sklearn.metrics import recall_score

    plt = _plt()
    rotulos = list(range(len(GESTOS)))
    r2 = recall_score(y, pred_e2, labels=rotulos, average=None, zero_division=0)
    r4 = recall_score(y, pred_e4, labels=rotulos, average=None, zero_division=0)
    x = np.arange(len(GESTOS))
    fig, ax = plt.subplots(figsize=(7, 3.6))
    ax.bar(x - 0.2, r2, 0.4, label="E2: só HaGRID", color="#9ca3af")
    ax.bar(x + 0.2, r4, 0.4, label="E4: HaGRID + coleta própria", color="#0e7490")
    for xi, v in zip(x, r4):
        ax.text(xi + 0.2, v + 0.01, f"{v:.2f}", ha="center", fontsize=8)
    ax.set_xticks(x, GESTOS)
    ax.set_ylim(0, 1.08)
    ax.set_ylabel("acerto (recall)")
    ax.set_title(titulo)
    ax.legend(loc="lower left", fontsize=8)
    for lado in ("top", "right"):
        ax.spines[lado].set_visible(False)
    fig.tight_layout()
    fig.savefig(caminho, dpi=130)
    plt.close(fig)


def experimentos_proprios(hagrid: pd.DataFrame, propria: pd.DataFrame, pasta: Path) -> dict:
    """E2 (HaGRID → própria, por domínio), E3 (só própria, por pessoa) e E4 (HaGRID + própria)."""
    from sklearn.model_selection import GroupKFold

    rng = np.random.default_rng(SEMENTE)
    res: dict = {"pessoas": int(propria["pessoa_id"].nunique()), "amostras": int(len(propria))}
    X_h, y_h = montar(hagrid[hagrid["divisao"] == "train"], True, rng)
    modelo_h = criar("mlp").fit(X_h, y_h)

    for dominio, grupo in propria.groupby("dominio"):
        X, y = montar_propria(grupo, False, rng)
        pred = modelo_h.predict(X)
        res[f"E2_{dominio}"] = metricas(y, pred)
        figura_confusao(y, pred, f"E2 HaGRID → própria ({dominio})", pasta / f"e2_confusao_{dominio}.png")
        # Unidade de validação: pessoa (o ideal); com uma pessoa só, sessão (arquivo); com uma
        # sessão só, gravação (cada clipe de 10 s). Os dois últimos medem PERSONALIZAÇÃO para
        # essa pessoa, não generalização para pessoas novas.
        coluna, res[f"validacao_{dominio}"] = "pessoa_id", "por pessoa"
        if grupo["pessoa_id"].nunique() < 2 and "sessao" in grupo:
            if grupo["sessao"].nunique() >= 2:
                coluna, res[f"validacao_{dominio}"] = "sessao", "por sessão (1 pessoa)"
            else:
                grupo = grupo.assign(clipe=grupo["sessao"].astype(str) + "/" + grupo["gravacao"].astype(str))
                coluna, res[f"validacao_{dominio}"] = "clipe", "por gravação (1 pessoa, 1 sessão)"
        grupos = grupo[coluna].unique()
        if len(grupos) < 2:
            res[f"E3_{dominio}"] = res[f"E4_{dominio}"] = "precisa de ≥ 2 pessoas ou sessões"
            continue
        # Mesmo procedimento do treino do app: o lado de treino da coleta própria recebe
        # aumento de dados; o lado de teste, não.
        ys, p2, p3, p4, por_teste = [], [], [], [], {}
        for _, te in GroupKFold(min(5, len(grupos))).split(grupos, groups=grupos):
            no_teste = grupo[coluna].isin(grupos[te])
            X_tr, y_tr = montar_propria(grupo[~no_teste], True, rng)
            X_te, y_te = montar_propria(grupo[no_teste], False, rng)
            a2 = modelo_h.predict(X_te)
            a3 = criar("mlp").fit(X_tr, y_tr).predict(X_te)
            a4 = criar("mlp").fit(np.vstack([X_h, X_tr]), np.concatenate([y_h, y_tr])).predict(X_te)
            por_teste[", ".join(sorted(grupos[te]))] = {
                e: round(metricas(y_te, a)["f1_macro"], 3) for e, a in (("E2", a2), ("E3", a3), ("E4", a4))}
            ys.append(y_te); p2.append(a2); p3.append(a3); p4.append(a4)
        y_cv, p2, p3, p4 = (np.concatenate(v) for v in (ys, p2, p3, p4))
        res[f"E3_{dominio}"] = metricas(y_cv, p3)
        res[f"E4_{dominio}"] = metricas(y_cv, p4)
        res[f"F1_por_grupo_de_teste_{dominio}"] = por_teste
        figura_e2_e4(y_cv, p2, p4, f"Acerto por gesto na coleta própria ({dominio})",
                     pasta / f"e2_e4_por_gesto_{dominio}.png")
        # E5 na coleta própria: centenas de quadros quase iguais por pessoa → aqui o
        # vazamento da divisão aleatória aparece (na HaGRID cada pessoa tem ~1 mão).
        from sklearn.model_selection import KFold, cross_val_predict
        p5 = cross_val_predict(criar("mlp"), X, y, cv=KFold(5, shuffle=True, random_state=SEMENTE))
        res[f"E5_{dominio}_aleatoria"] = metricas(y, p5)
    # Transferência entre domínios: HaGRID + coleta do PC → testado no celular. É o modelo
    # que o app usava antes da coleta no celular.
    dominios = set(propria["dominio"])
    if {"pc", "cardboard"} <= dominios:
        X_pc, y_pc = montar_propria(propria[propria["dominio"] == "pc"], True, rng)
        X_c, y_c = montar_propria(propria[propria["dominio"] == "cardboard"], False, rng)
        modelo = criar("mlp").fit(np.vstack([X_h, X_pc]), np.concatenate([y_h, y_pc]))
        res["E4_pc_para_cardboard"] = metricas(y_c, modelo.predict(X_c))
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
        print("✓ E2–E4:", {k: (round(v["f1_macro"], 3) if isinstance(v, dict) and "f1_macro" in v else v) for k, v in r.items()})

    (args.saida / "experimentos.json").write_text(json.dumps(resultados, indent=2, ensure_ascii=False))
    print(f"-> {args.saida / 'experimentos.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
