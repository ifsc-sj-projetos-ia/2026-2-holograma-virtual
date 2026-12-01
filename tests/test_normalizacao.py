import numpy as np
import pytest

from holograma.normalizacao import aumentar, features2d
from holograma.treino import GESTOS, prever_regra


@pytest.fixture
def mao():
    rng = np.random.default_rng(0)
    p = rng.uniform(0.3, 0.7, (21, 2))
    p[9] = p[0] + [0.0, -0.1]
    return p


def test_pulso_na_origem_e_escala_unitaria(mao):
    f = features2d(mao, 640, 480).reshape(21, 2)
    np.testing.assert_allclose(f[0], 0, atol=1e-12)
    assert np.linalg.norm(f[9]) == pytest.approx(1)


def test_invariante_a_posicao_e_tamanho(mao):
    outra = (mao - mao[0]) * 0.5 + mao[0] + [0.1, -0.05]
    np.testing.assert_allclose(features2d(mao, 640, 480), features2d(outra, 640, 480), atol=1e-9)


def test_lote_igual_a_individual(mao):
    lote = np.stack([mao, mao[::-1]])
    np.testing.assert_allclose(features2d(lote, 640, 480)[0], features2d(mao, 640, 480))


def test_lote_vazio():
    assert features2d(np.empty((0, 21, 2))).shape == (0, 42)


def test_degenerada_vira_nan():
    assert np.isnan(features2d(np.full((21, 2), 0.5))).all()


def test_aumento_mantem_originais_e_espelha(mao):
    rng = np.random.default_rng(1)
    a = aumentar(mao[None], rng, copias=2, esticar=(1, 1), girar_graus=0)
    assert a.shape == (3, 21, 2)
    np.testing.assert_allclose(a[0], mao)
    # primeira cópia é espelhada em torno do pulso
    np.testing.assert_allclose(a[1][:, 0] - mao[0, 0], -(mao[:, 0] - mao[0, 0]), atol=1e-12)


def _mao_geometrica(esticados, pinca=False):
    """Mão em pé nas features normalizadas (pulso na origem, médio MCP em y=-1)."""
    p = np.zeros((21, 2))
    bases = [(-0.35, -1.0), (0.0, -1.0), (0.3, -0.95), (0.55, -0.85)]
    for d, (bx, by) in enumerate(bases):
        for k in range(4):
            comp = (1.0 if esticados[d] else -0.3) * k / 3
            p[5 + 4 * d + k] = (bx, by - comp)
    p[1:5] = np.linspace((-0.2, -0.15), (-0.9, -0.6), 4)
    if pinca:
        p[4] = p[8] + 0.01
    return p.reshape(-1)


@pytest.mark.parametrize("esperado, esticados, pinca", [
    ("ABERTA", [1, 1, 1, 1], False),
    ("PUNHO", [0, 0, 0, 0], False),
    ("APONTAR", [1, 0, 0, 0], False),
    ("PINCA", [0, 1, 1, 1], True),
])
def test_regra_igual_ao_typescript(esperado, esticados, pinca):
    X = _mao_geometrica(esticados, pinca)[None]
    assert GESTOS[prever_regra(X)[0]] == esperado
