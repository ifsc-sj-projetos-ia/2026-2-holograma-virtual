"""Extrai da HaGRIDv2 (só anotações, sem imagens) um CSV balanceado de landmarks 2D.

Uso:
    python -m holograma.hagrid            # lê data/external/hagrid/annotations.zip
                                          # grava data/landmarks/hagrid_gestos.csv
"""

from __future__ import annotations

import argparse
import json
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd

from .constantes import (COLUNAS_XY, CSV_HAGRID, LIMITE_OUTRO_POR_CLASSE, LIMITE_POR_CLASSE, MAPA_HAGRID,
                         N_PONTOS, SEMENTE, ZIP_HAGRID)


def ler_classe(zf: zipfile.ZipFile, divisao: str, classe: str) -> list[dict]:
    """Uma linha por MÃO com o rótulo da classe e os 21 pontos."""
    nome = f"annotations/{divisao}/{classe}.json"
    if nome not in zf.namelist():
        return []
    dados = json.loads(zf.read(nome))
    linhas = []
    for img_id, anot in dados.items():
        meta = anot.get("meta") or {}
        pontos = anot.get("hand_landmarks") or []
        for k, (rotulo, lm) in enumerate(zip(anot.get("labels", []), pontos)):
            if rotulo != classe or len(lm) != N_PONTOS:
                continue
            linha = {
                "fonte": "hagrid",
                "dominio": "frontal",
                "divisao": divisao,
                "pessoa_id": anot["user_id"],
                "amostra_id": f"{img_id}#{k}",
                "classe_original": classe,
                "gesto": MAPA_HAGRID[classe],
                "idade": _primeiro(meta.get("age"), k),
                "genero": _primeiro(meta.get("gender"), k),
                "etnia": _primeiro(meta.get("race"), k),
            }
            linha.update(zip(COLUNAS_XY, np.asarray(lm, dtype=np.float64).reshape(-1).round(5)))
            linhas.append(linha)
    return linhas


def _primeiro(valores, k):
    if not valores:
        return None
    return valores[k] if k < len(valores) else valores[0]


def extrair(zip_path: Path = ZIP_HAGRID) -> pd.DataFrame:
    rng = np.random.default_rng(SEMENTE)
    partes = []
    with zipfile.ZipFile(zip_path) as zf:
        for divisao in ("train", "val", "test"):
            for classe, gesto in MAPA_HAGRID.items():
                linhas = ler_classe(zf, divisao, classe)
                if not linhas:
                    continue
                limite = (LIMITE_OUTRO_POR_CLASSE if gesto == "OUTRO" and classe != "no_gesture"
                          else LIMITE_POR_CLASSE)[divisao]
                df = pd.DataFrame(linhas)
                if len(df) > limite:
                    df = df.iloc[rng.choice(len(df), limite, replace=False)]
                partes.append(df)
                print(f"  {divisao:5s} {classe:14s} → {gesto:7s} {len(df):5d} mãos "
                      f"({df['pessoa_id'].nunique()} pessoas)")
    return pd.concat(partes, ignore_index=True)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--zip", type=Path, default=ZIP_HAGRID)
    parser.add_argument("--saida", type=Path, default=CSV_HAGRID)
    args = parser.parse_args(argv)
    df = extrair(args.zip)
    args.saida.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(args.saida, index=False)
    print(f"\n{len(df)} mãos, {df['pessoa_id'].nunique()} pessoas → {args.saida}")
    print(df.groupby(["divisao", "gesto"]).size().unstack(fill_value=0))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
