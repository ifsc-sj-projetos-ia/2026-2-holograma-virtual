"""Leitura da coleta própria (CSVs baixados da página /coleta do app)."""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from .constantes import COLUNAS_XY, GESTOS, RAIZ

PASTA_LANDMARKS = RAIZ / "data" / "landmarks"
COLUNAS_OBRIGATORIAS = ["fonte", "dominio", "pessoa_id", "gravacao", "gesto", "mao", "largura", "altura", *COLUNAS_XY]


def validar(df: pd.DataFrame, origem: str = "") -> pd.DataFrame:
    faltando = [c for c in COLUNAS_OBRIGATORIAS if c not in df.columns]
    if faltando:
        raise ValueError(f"{origem}: colunas faltando {faltando[:5]}…")
    desconhecidos = set(df["gesto"]) - set(GESTOS)
    if desconhecidos:
        raise ValueError(f"{origem}: gestos desconhecidos {sorted(desconhecidos)}")
    if not set(df["dominio"]) <= {"pc", "cardboard"}:
        raise ValueError(f"{origem}: domínio inválido {sorted(set(df['dominio']))}")
    return df


def carregar_propria(pasta: Path = PASTA_LANDMARKS, padrao: str = "propria_*.csv") -> pd.DataFrame:
    """Concatena os CSVs da coleta própria. Devolve um DataFrame vazio se não houver nenhum.

    Cada arquivo é uma sessão de gravação (coluna `sessao`, o nome do arquivo): com uma
    pessoa só, a validação pode separar por sessão em vez de por pessoa."""
    arquivos = sorted(Path(pasta).glob(padrao))
    if not arquivos:
        return pd.DataFrame(columns=COLUNAS_OBRIGATORIAS)
    partes = [validar(pd.read_csv(a, dtype={"pessoa_id": str}), a.name).assign(sessao=a.stem) for a in arquivos]
    return pd.concat(partes, ignore_index=True)
