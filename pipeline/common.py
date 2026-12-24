"""Shared definitions for the ATLAS data pipeline."""
import os
import numpy as np

RAW = os.environ.get("ATLAS_RAW", os.path.join(os.path.dirname(__file__), "raw"))
OUT = os.path.join(os.path.dirname(__file__), "..", "public")

# ---- sectors -------------------------------------------------------------
SECTORS = [
    ("Agriculture", ["A01", "A02", "A03"]),
    ("Oil, gas & coal", ["B05", "B06", "B09"]),
    ("Ores & minerals", ["B07", "B08"]),
    ("Food products", ["C10T12"]),
    ("Refined fuels", ["C19"]),
    ("Chemicals & pharma", ["C20", "C21", "C22"]),
    ("Metals & materials", ["C23", "C24A", "C24B", "C25"]),
    ("Consumer goods", ["C13T15", "C16", "C17_18", "C31T33"]),
    ("Electronics", ["C26", "C27"]),
    ("Machinery", ["C28"]),
    ("Vehicles", ["C29", "C301", "C302T309"]),
    ("Utilities & construction", ["D", "E", "F"]),
    ("Transport & logistics", ["H49", "H50", "H51", "H52", "H53"]),
    ("Services", ["G", "I", "J58T60", "J61", "J62_63", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T"]),
]
N_GOODS = 11

# ---- vessel classes --------------------------------------------------------
CLASSES = ["Container", "Tanker", "Gas carrier", "Dry bulk", "Car carrier"]


def hs_sector(k):
    """HS6 (int) -> sector index, vectorised."""
    h2, h4 = k // 10000, k // 100
    s = np.full(k.shape, 7)
    s[h2 <= 14] = 0
    s[(h2 == 2) | (h2 == 4) | (h2 == 16)] = 3
    s[(h2 >= 15) & (h2 <= 24)] = 3
    s[(h2 == 25) | (h2 == 26)] = 2
    s[h2 == 27] = 4
    s[np.isin(h4, [2701, 2702, 2703, 2704, 2709, 2711])] = 1
    s[(h2 >= 28) & (h2 <= 40)] = 5
    s[(h2 >= 68) & (h2 <= 83)] = 6
    s[h2 == 84] = 9
    s[np.isin(h4, [8443, 8470, 8471, 8472, 8473]) | (h2 == 85) | (h2 == 90)] = 8
    s[(h2 >= 86) & (h2 <= 89)] = 10
    return s


def hs_class(k):
    """HS6 (int) -> vessel class index."""
    h2, h4 = k // 10000, k // 100
    c = np.zeros(k.shape, dtype=int)
    c[np.isin(h4, [2707, 2709, 2710, 2712, 2901, 2902, 2905, 2207, 2815, 2807]) | np.isin(h4, [1507, 1511, 1512, 1514])] = 1
    c[np.isin(h4, [2711, 2814])] = 2
    c[np.isin(h4, [1701, 1201, 1205, 2302, 2303, 2304, 2306, 2701, 2702, 2703, 2704, 2713, 2708, 7201, 7203, 7204, 7206, 7207, 7208, 7213, 7214, 4401, 4403, 4407])
      | np.isin(h2, [10, 25, 26, 31])] = 3
    c[np.isin(h4, [8701, 8702, 8703, 8704, 8705, 8429, 8430])] = 4
    return c


def hav(lon1, lat1, lon2, lat2):
    a, b, c, d = map(np.radians, (lon1, lat1, lon2, lat2))
    h = np.sin((d - b) / 2) ** 2 + np.cos(b) * np.cos(d) * np.sin((c - a) / 2) ** 2
    return 12742.0176 * np.arcsin(np.sqrt(np.clip(h, 0, 1)))
