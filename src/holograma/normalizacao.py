"""Features 2D da mão. DEVE dar o mesmo resultado que `web/lib/normalizacao.ts`.

Isso é verificado por um teste de paridade: o Python gera `web/lib/__tests__/paridade.json`
e o Vitest confere que o TypeScript chega aos mesmos números.
"""

from __future__ import annotations

import numpy as np

VERSAO_FEATURES = "2d-v1"
PULSO, MEDIO_MCP = 0, 9


def features2d(pontos: np.ndarray, largura=1.0, altura=1.0) -> np.ndarray:
    """(N, 21, 2) ou (21, 2) em coordenadas [0, 1] → (N, 42) ou (42,).

    Proporção (pixels) → pulso na origem → divide pela distância pulso–base do médio.
    Mãos degeneradas viram NaN.
    """
    p = np.asarray(pontos, dtype=np.float64)
    unica = p.ndim == 2
    if unica:
        p = p[None]
    n = p.shape[0]
    if n == 0:
        return np.empty((0, 42))
    p = p[:, :, :2].copy()
    p[:, :, 0] *= np.broadcast_to(np.asarray(largura, dtype=np.float64), (n,))[:, None]
    p[:, :, 1] *= np.broadcast_to(np.asarray(altura, dtype=np.float64), (n,))[:, None]
    p -= p[:, PULSO:PULSO + 1]
    escala = np.linalg.norm(p[:, MEDIO_MCP], axis=1)
    escala = np.where(escala > 1e-9, escala, np.nan)
    f = (p / escala[:, None, None]).reshape(n, -1)
    return f[0] if unica else f


def aumentar(pontos: np.ndarray, rng: np.random.Generator, copias: int = 2,
             esticar=(0.6, 1.7), girar_graus: float = 25.0) -> np.ndarray:
    """Aumento de dados em coordenadas brutas (N, 21, 2).

    - espelhamento horizontal em metade das cópias → funciona com as duas mãos;
    - esticamento horizontal aleatório → a HaGRID não informa a proporção das imagens;
    - pequena rotação → mão um pouco inclinada.
    Devolve as originais + `copias` versões aumentadas, em ordem (originais primeiro).
    """
    saida = [pontos]
    for c in range(copias):
        p = pontos.copy()
        centro = p[:, :1]
        p = p - centro
        if c % 2 == 0:
            p[:, :, 0] *= -1
        fator = np.exp(rng.uniform(np.log(esticar[0]), np.log(esticar[1]), size=(len(p), 1)))
        p[:, :, 0] *= fator
        ang = np.deg2rad(rng.uniform(-girar_graus, girar_graus, size=len(p)))
        cos, sin = np.cos(ang)[:, None], np.sin(ang)[:, None]
        x, y = p[:, :, 0].copy(), p[:, :, 1].copy()
        p[:, :, 0] = cos * x - sin * y
        p[:, :, 1] = sin * x + cos * y
        saida.append(p + centro)
    return np.concatenate(saida)
