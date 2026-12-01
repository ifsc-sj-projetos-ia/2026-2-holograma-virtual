from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from holograma.coleta import carregar_propria, validar
from holograma.constantes import COLUNAS_XY, GESTOS
from holograma.experimentos import experimentos_proprios

FIXTURE = Path(__file__).parents[1] / "web" / "lib" / "__tests__" / "coleta_exemplo_sintetico.csv"


def test_le_o_csv_gerado_pelo_app(tmp_path):
    """Contrato TS → Python: o CSV exportado pela página /coleta é lido sem perdas."""
    if not FIXTURE.exists():
        pytest.skip("gere com `npm test` em web/")
    (tmp_path / "propria_s01_pc.csv").write_text(FIXTURE.read_text())
    df = carregar_propria(tmp_path)
    assert len(df) == 10
    assert set(df["gesto"]) == set(GESTOS)
    assert df["pessoa_id"].astype(str).isin(["s01", "s02"]).all()


def test_sem_arquivos_devolve_vazio(tmp_path):
    assert carregar_propria(tmp_path).empty


def test_validacao_recusa_gesto_desconhecido():
    df = pd.DataFrame({c: [0.0] for c in COLUNAS_XY})
    df = df.assign(fonte="propria", dominio="pc", pessoa_id="p1", gravacao=1, gesto="JOINHA", mao="Right",
                   largura=640, altura=480)
    with pytest.raises(ValueError, match="gestos desconhecidos"):
        validar(df)


def _bases(rng) -> dict:
    bases = {g: rng.uniform(0.3, 0.7, (21, 2)) for g in GESTOS}
    for b in bases.values():
        b[9] = b[0] + [0, -0.1]
    return bases


def _maos_sinteticas(bases: dict, n_pessoas: int, por_gesto: int, fonte: str, rng) -> pd.DataFrame:
    """Uma 'mão' base por gesto (a mesma nas duas fontes), com ruído: separável, para testar o encanamento."""
    linhas = []
    for p in range(n_pessoas):
        for g in GESTOS:
            for _ in range(por_gesto):
                pts = bases[g] + rng.normal(0, 0.004, (21, 2))
                linha = dict(zip(COLUNAS_XY, pts.reshape(-1)))
                linha.update(fonte=fonte, dominio="pc" if fonte == "propria" else "frontal",
                             divisao="train", pessoa_id=f"{fonte}{p}", gravacao=1, gesto=g, mao="Right",
                             largura=1, altura=1, classe_original=g.lower())
                linhas.append(linha)
    return pd.DataFrame(linhas)


def test_experimentos_proprios_rodam_e_nao_escrevem_fora_da_pasta(tmp_path):
    rng = np.random.default_rng(0)
    bases = _bases(rng)
    hagrid = _maos_sinteticas(bases, 4, 15, "hagrid", rng)
    propria = _maos_sinteticas(bases, 3, 10, "propria", rng)
    res = experimentos_proprios(hagrid, propria, tmp_path)
    assert res["pessoas"] == 3
    for chave in ("E2_pc", "E3_pc", "E4_pc", "E5_pc_aleatoria"):
        assert res[chave]["f1_macro"] > 0.9
    assert (tmp_path / "e2_confusao_pc.png").exists()


def test_uma_pessoa_com_duas_sessoes_valida_por_sessao(tmp_path):
    rng = np.random.default_rng(0)
    bases = _bases(rng)
    hagrid = _maos_sinteticas(bases, 4, 15, "hagrid", rng)
    propria = _maos_sinteticas(bases, 2, 10, "propria", rng)
    propria["sessao"] = propria["pessoa_id"].map({p: f"sessao_{i}" for i, p in enumerate(propria["pessoa_id"].unique())})
    propria["pessoa_id"] = "p01"
    res = experimentos_proprios(hagrid, propria, tmp_path)
    assert res["pessoas"] == 1
    assert res["validacao_pc"] == "por sessão (1 pessoa)"
    assert res["E4_pc"]["f1_macro"] > 0.9
    assert set(res["F1_por_grupo_de_teste_pc"]) == {"sessao_0", "sessao_1"}
    assert (tmp_path / "e2_e4_por_gesto_pc.png").exists()


def test_montar_propria_corrige_proporcao_e_aumenta(tmp_path):
    """A coleta própria entra no treino na mesma escala da HaGRID (x × largura/altura)."""
    from holograma.normalizacao import features2d
    from holograma.treino import montar_propria

    if not FIXTURE.exists():
        pytest.skip("gere com `npm test` em web/")
    (tmp_path / "propria_s01_pc.csv").write_text(FIXTURE.read_text())
    df = carregar_propria(tmp_path)
    X, y = montar_propria(df, False, np.random.default_rng(0))
    assert X.shape == (10, 42)
    esperado = features2d(df[COLUNAS_XY].to_numpy(float).reshape(-1, 21, 2), 640, 480)
    np.testing.assert_allclose(X, esperado, atol=1e-9)
    X_aum, y_aum = montar_propria(df, True, np.random.default_rng(0))
    assert len(y_aum) == 3 * len(y)


def test_uma_sessao_valida_por_gravacao(tmp_path):
    rng = np.random.default_rng(0)
    bases = _bases(rng)
    hagrid = _maos_sinteticas(bases, 4, 15, "hagrid", rng)
    propria = _maos_sinteticas(bases, 1, 30, "propria", rng)
    propria["sessao"] = "s1"
    propria["gravacao"] = np.arange(len(propria)) % 4
    res = experimentos_proprios(hagrid, propria, tmp_path)
    assert res["validacao_pc"] == "por gravação (1 pessoa, 1 sessão)"
    assert res["E4_pc"]["f1_macro"] > 0.9
