"""Selects gateway ports from IMF PortWatch and derives per-class call weights."""
import json
import numpy as np
import pandas as pd
from common import RAW, hav

COLS = ["container", "tanker", "tanker", "dry_bulk", "RoRo"]  # PortWatch has no gas class; use tanker
FORCE = {"SAU": ["Yanbu", "Ras Tanura", "Jeddah"], "ARE": ["Fujairah", "Jebel Ali"], "RUS": ["Novorossiysk", "Primorsk", "Murmansk"],
         "AUS": ["Port Hedland", "Newcastle", "Melbourne", "Fremantle"], "BRA": ["Santos", "Itaqui", "Tubarao"], "ZAF": ["Richards Bay", "Cape Town"],
         "EGY": ["Alexandria"], "OMN": ["Salalah"], "CAN": ["Vancouver", "Montreal", "Halifax"]}


def load():
    d = sum([json.load(open(f"{RAW}/pw/ports{i}.json"))["features"] for i in (1, 2, 3)], [])
    df = pd.DataFrame([f["attributes"] for f in d]).drop_duplicates("portid")
    df = df[df.ISO3.notna()].copy()
    df["w"] = df.vessel_count_total + 2 * df.vessel_count_container.fillna(0)
    return df


def gateways():
    df = load()
    out = []
    for iso, g in df.groupby("ISO3"):
        g = g.sort_values("w", ascending=False)
        tot = g.w.sum()
        if tot < 250:
            continue
        cap = int(np.clip(1 + np.log2(max(tot, 1) / 6000), 1, 7))
        sel = []
        for name in FORCE.get(iso, []):
            m = g[g.portname.str.contains(name)]
            if len(m):
                sel.append(m.iloc[0])
        for _, r in g.iterrows():
            if len(sel) >= max(cap, len(FORCE.get(iso, []))):
                break
            if r.w < .025 * tot and sel:
                continue
            if all(hav(r.lon, r.lat, s.lon, s.lat) > (450 if tot > 60000 else 550) for s in sel):
                sel.append(r)
        P = np.array([[s.lon, s.lat] for s in sel])
        near = np.argmin([hav(g.lon.values, g.lat.values, p[0], p[1]) for p in P], axis=0)
        W = np.zeros((len(sel), 5))
        for c, col in enumerate(COLS):
            v = g[f"vessel_count_{col}"].fillna(0).values
            for k in range(len(sel)):
                W[k, c] = v[near == k].sum()
            W[:, c] = W[:, c] / W[:, c].sum() if W[:, c].sum() > 0 else [s.w / sum(x.w for x in sel) for s in sel]
        for k, s in enumerate(sel):
            out.append(dict(name=s.portname.split(" (")[0].replace(" Port", ""), iso=iso, lon=round(s.lon, 3), lat=round(s.lat, 3),
                            calls=int(g.vessel_count_total.values[near == k].sum()), w=W[k].round(4).tolist()))
    return out


if __name__ == "__main__":
    G = gateways()
    print(len(G), len({g["iso"] for g in G}))
    for i in ["USA", "CHN", "SAU", "ARE", "RUS", "EGY", "DEU", "PAN", "CAN", "IRN", "IND", "AUS"]:
        print(i, [(g["name"], g["w"]) for g in G if g["iso"] == i])
