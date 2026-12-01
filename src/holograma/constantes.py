"""Classes, mapeamento HaGRID → gestos do projeto e caminhos."""

from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
ZIP_HAGRID = RAIZ / "data" / "external" / "hagrid" / "annotations.zip"
CSV_HAGRID = RAIZ / "data" / "landmarks" / "hagrid_gestos.csv"
MODELO_WEB = RAIZ / "web" / "public" / "modelo_gestos.json"
PASTA_RESULTADOS = RAIZ / "results"

GESTOS = ["ABERTA", "PUNHO", "PINCA", "APONTAR", "OUTRO"]

# Escolhido pela geometria dos pontos (docs/02_dados.md).
MAPA_HAGRID = {
    "palm": "ABERTA",
    "stop": "ABERTA",
    "fist": "PUNHO",
    "grip": "PINCA",
    "ok": "PINCA",
    "one": "APONTAR",
    "no_gesture": "OUTRO",
    # gestos que não são nenhum dos 4: exemplos negativos ("OUTRO")
    "like": "OUTRO",
    "dislike": "OUTRO",
    "peace": "OUTRO",
    "call": "OUTRO",
    "rock": "OUTRO",
    "three": "OUTRO",
    "four": "OUTRO",
    "mute": "OUTRO",
    "little_finger": "OUTRO",
    "middle_finger": "OUTRO",
    "two_up": "OUTRO",
    "three_gun": "OUTRO",
    "thumb_index": "OUTRO",
    "grabbing": "OUTRO",
}

# Máximo de mãos por classe da HaGRID e por divisão (mantém o CSV pequeno e balanceado).
LIMITE_POR_CLASSE = {"train": 3000, "val": 600, "test": 1200}
LIMITE_OUTRO_POR_CLASSE = {"train": 400, "val": 80, "test": 160}

N_PONTOS = 21
COLUNAS_XY = [f"{e}{i}" for i in range(N_PONTOS) for e in "xy"]
SEMENTE = 42
