"""Aggregates OECD ICIO 2023 and CEPII BACI 2023 into the simulation's baseline."""
import json
import pickle
import warnings
import numpy as np
import pandas as pd
from common import RAW, OUT, SECTORS, N_GOODS, CLASSES, hs_sector, hs_class, hav
warnings.filterwarnings("ignore")
S, C = len(SECTORS), len(CLASSES)

# ---- ICIO ------------------------------------------------------------------
import os
if not os.path.exists(f"{RAW}/io/icio.npz"):
    import rdata
    r = rdata.read_rds(f"{RAW}/io/icio2023.rds")
    np.savez(f"{RAW}/io/icio.npz", Z=np.asarray(r["Z"], "f4"), FD=np.asarray(r["FD"], "f4"), VA=np.asarray(r["VA"], "f4").ravel(),
             rows=np.array([str(x) for x in r["Z"][r["Z"].dims[0]].values]))
z = np.load(f"{RAW}/io/icio.npz")
rows = [str(x) for x in z["rows"]]
ne = {f["properties"]["ADM0_A3"]: f["properties"] for f in json.load(open(f"{RAW}/ne/ne_50m_admin_0_countries.geojson"))["features"]}
# ICIO regional blocks. The package does not spell the codes out; membership was inferred by matching
# block GDP and industry mix to UN subregions (e.g. S3_X = western Asia: 1.01 $T, half of output is oil and gas).
GROUP = {"F4_X": ("XNA", "Other North Africa", 3, 27.5), "F6_X": ("XSS", "Other sub-Saharan Africa", 34, -6), "S3_X": ("XWA", "Other western Asia & Gulf", 45.5, 31.5),
         "S7_X": ("XSA", "Iran & other southern Asia", 55, 32.5), "S4_X": ("XCA", "Other central Asia", 64, 41), "A7_X": ("XSM", "Other South America", -60, -20),
         "A9_X": ("XCB", "Other Caribbean & Central America", -80, 21), "E_O": ("XEU", "Other Europe", 20.5, 43.5)}
SUB = {"Northern Africa": "XNA", "Western Africa": "XSS", "Eastern Africa": "XSS", "Middle Africa": "XSS", "Southern Africa": "XSS", "Western Asia": "XWA", "Southern Asia": "XSA",
       "Central Asia": "XCA", "South America": "XSM", "Caribbean": "XCB", "Central America": "XCB", "Southern Europe": "XEU", "Eastern Europe": "XEU", "Western Europe": "XEU", "Northern Europe": "XEU"}
ind = [r[4:] for r in rows[:50]] * 96
ctry = []
for k in range(96):
    c = rows[k * 50][: -len("_A01")]
    ctry += [c if len(c) == 3 and c.isalpha() and c != "ROW" else GROUP[c][0] if c in GROUP else "ROW"] * 50
AREAS = sorted({c for c in ctry if c[0] != "X" and c != "ROW"}) + sorted(v[0] for v in GROUP.values()) + ["ROW"]
R = len(AREAS); ai = {a: i for i, a in enumerate(AREAS)}
GN = {v[0]: v[1:] for v in GROUP.values()}
def aof(iso):
    if iso in ai: return ai[iso]
    return ai.get(SUB.get((ne.get(iso) or {}).get("SUBREGION")), R - 1)
si = {i: k for k, (_, l) in enumerate(SECTORS) for i in l}
area = np.array([ai[c] for c in ctry]); sec = np.array([si[i] for i in ind])
g = area * S + sec; n = R * S
def agg(M, gi, gj, a, b):
    t = np.zeros((a, M.shape[1])); np.add.at(t, gi, M); u = np.zeros((a, b)); np.add.at(u.T, gj, t.T); return u
Z = np.maximum(agg(z["Z"], g, g, n, n), 0)
FDc = np.array([ai[ctry[k * 50]] for k in range(96)]).repeat(6)
FDraw = z["FD"]
F = np.maximum(agg(FDraw, g, FDc, n, R), 0)
HH = np.tile([1, 1, 0, 0, 0, 1], 96).astype(bool)
Fh = np.maximum(agg(FDraw[:, HH], g, FDc[HH], n, R), 0)
VA = np.zeros(n); np.add.at(VA, g, z["VA"])
X = Z.sum(1) + F.sum(1)
VA = np.maximum(VA, .02 * X)
# pooled form: T[o,d,s] trade, U[d,s,j] input use, FD[d,s] final use
Z4 = Z.reshape(R, S, R, S); F3 = F.reshape(R, S, R)
T = Z4.sum(3).transpose(0, 2, 1) + F3.transpose(0, 2, 1)
U = Z4.sum(0)
U = U.transpose(1, 0, 2)
FD, FH = F3.sum(0).T, Fh.reshape(R, S, R).sum(0).T
X, VA = X.reshape(R, S), VA.reshape(R, S)
assert abs(T.sum((0)) - (U.sum(2) + FD)).max() < 1, "pool balance"
print("areas", R, "GDP $T", VA.sum() / 1e6, "trade $T", (T.sum() - np.einsum("iis->", T)) / 1e6)
T.astype("<f4").tofile(f"{OUT}/data/trade.bin")
np.concatenate([a.astype("<f4").ravel() for a in (U, FD, FH, X, VA)]).tofile(f"{OUT}/data/economy.bin")

# ---- freight from BACI -------------------------------------------------------
net = pickle.load(open(f"{RAW}/network.pkl", "rb")); G = net["gateways"]
cc = pd.read_csv(f"{RAW}/baci/x/country_codes_V202501.csv").set_index("country_code").country_iso3.to_dict()
cc[490] = "TWN"
b = pd.read_csv(f"{RAW}/baci/x/BACI_HS22_Y2023_V202501.csv", usecols=["i", "j", "k", "v", "q"], dtype={"q": str})
b["q"] = pd.to_numeric(b.q, errors="coerce"); k = b.k.values
b["s"], b["c"] = hs_sector(k), hs_class(k)
b["gas"] = np.isin(k, [271121]); b["crude"] = k // 100 == 2709; b["ore"] = k // 100 == 2601
med = b[b.q > 0].groupby("s").apply(lambda d: d.v.sum() / d.q.sum())
b["q"] = b.q.fillna(b.v / b.s.map(med))
b["oi"], b["di"] = b.i.map(cc), b.j.map(cc)
b = b[b.oi.notna() & b.di.notna() & (b.oi != b.di)]
print("BACI Gt", b.q.sum() / 1e9, "crude Gt", b.q[b.crude].sum() / 1e9, "iron ore Gt", b.q[b.ore].sum() / 1e9)
# value split of each goods sector over vessel classes (economic delays follow the vessel)
sc = b[~b.gas].groupby(["s", "c"]).v.sum().unstack(fill_value=0).reindex(range(N_GOODS), fill_value=0)
sc = sc.div(sc.sum(1), axis=0)
# commodity unit values matter for freight cost: tonnes per $k by sector
ton = b.groupby("s").q.sum() / b.groupby("s").v.sum()
p = b[~b.gas].groupby(["oi", "di", "c"])[["q", "v"]].sum().reset_index()

MAP = {"AUT": "DEU:Hamburg|SVN", "CHE": "NLD", "CZE": "DEU", "SVK": "SVN", "HUN": "SVN", "LUX": "BEL", "SRB": "MNE", "MKD": "GRC", "BLR": "LTU", "MDA": "ROU", "ARM": "GEO",
       "AZE": "GEO", "KAZ": "RUS:Novorossiysk", "UZB": "RUS:Novorossiysk", "TKM": "IRN", "KGZ": "CHN", "TJK": "IRN", "AFG": "PAK", "MNG": "CHN:Qingdao", "NPL": "IND:Visakhapatnam",
       "BTN": "IND:Visakhapatnam", "LAO": "VNM", "ETH": "DJI", "SSD": "KEN", "UGA": "KEN", "RWA": "TZA", "BDI": "TZA", "ZMB": "TZA", "MWI": "MOZ", "ZWE": "MOZ", "BWA": "ZAF:Richards Bay",
       "LSO": "ZAF:Richards Bay", "SWZ": "ZAF:Richards Bay", "MLI": "SEN", "BFA": "CIV", "NER": "BEN", "TCD": "CMR", "CAF": "CMR", "BOL": "CHL", "PRY": "ARG", "BIH": "HRV", "PSE": "ISR", "MAC": "HKG", "SMR": "ITA", "AND": "ESP"}
by = {}
for i, x in enumerate(G):
    by.setdefault(x["iso"], []).append(i)
def gw(iso, c):
    m = by.get(iso)
    if m is None and iso in MAP:
        t = MAP[iso].split("|")[0].split(":"); m = by.get(t[0], [])
        if len(t) > 1: m = [i for i in m if G[i]["name"].startswith(t[1])] or m
    if not m: return [], []
    w = np.array([G[i]["w"][c] for i in m]); return m, w / w.sum() if w.sum() > 0 else np.ones(len(m)) / len(m)
AFRO = {"Africa"}; ISL = {"GBR", "IRL", "ISL", "JPN", "TWN", "PHL", "IDN", "LKA", "MDG", "CUB", "CYP", "MLT", "NZL", "AUS", "SGP", "MUS", "BHR", "PNG", "KOR", "HKG", "DOM", "HTI", "JAM", "TTO", "BRN"}
COL = {"BRN"}
def land(o, d):
    a, e = ne.get(o), ne.get(d)
    if not a or not e or o in ISL or d in ISL: return None
    ca, ce = a["CONTINENT"], e["CONTINENT"]
    if ca != ce and {ca, ce} != {"Asia", "Europe"} and not ({ca, ce} == {"Asia", "Africa"} and "EGY" in (o, d)): return None
    return hav(a["LABEL_X"], a["LABEL_Y"], e["LABEL_X"], e["LABEL_Y"])
SEA_OVERRIDE = {("CAN", "USA"): (.05, .12, .1, .35, .02), ("USA", "CAN"): (.05, .25, .1, .4, .02), ("MEX", "USA"): (.08, .85, .3, .6, .15), ("USA", "MEX"): (.08, .7, .1, .6, .15),
                ("RUS", "CHN"): (.45, .55, .9, .6, .3), ("RUS", "BLR"): (0,) * 5, ("KAZ", "CHN"): (.05, 0, 0, .05, 0), ("MNG", "CHN"): (0,) * 5, ("TKM", "CHN"): (0,) * 5, ("HKG", "CHN"): (.5, .9, .9, .9, .1), ("CHN", "HKG"): (.5, .9, .9, .9, .1)}
D0 = np.array([1900., 1100., 900., 750., 1500.])
def sea_share(o, d):
    if (o, d) in SEA_OVERRIDE: return np.array(SEA_OVERRIDE[o, d])
    if {o, d} == {"SGP", "MYS"}: return np.array([.4, .9, .9, .9, .5])
    D = land(o, d)
    if D is None: return np.ones(5)
    return 1 - .97 * np.exp(-(D / D0) ** 2)
ss = {}
def dist(i, j): return hav(G[i]["lon"], G[i]["lat"], G[j]["lon"], G[j]["lat"])
flows = {}
sh_num = np.zeros((R, R, C)); sh_den = np.zeros((R, R, C))
for o, d, c, q, v in p.itertuples(index=False):
    key = (o, d); sh = ss.get(key)
    if sh is None: sh = ss[key] = sea_share(o, d)
    ao, ad = aof(o), aof(d)
    sh_den[ao, ad, c] += v
    a, wa = gw(o, c); e, we = gw(d, c)
    if not a or not e or a == e: continue
    f = sh[c]; sh_num[ao, ad, c] += v * f
    if q * f < 50: continue
    # port choice: calls x distance decay (6 000 km for boxes, 9 000 km otherwise)
    W = np.array([[wa[x] * we[y] * np.exp(-dist(a[x], e[y]) / (6000 if c in (0, 4) else 9000)) for y in range(len(e))] for x in range(len(a))])
    W /= W.sum()
    for x in range(len(a)):
        for y in range(len(e)):
            if a[x] != e[y] and W[x, y] > .01:
                t = flows.setdefault((a[x], e[y], ao, ad, c), [0, 0]); t[0] += q * f * W[x, y]; t[1] += v * f * W[x, y]
print("seaborne Gt", sum(v[0] for v in flows.values()) / 1e9, "by class", {CLASSES[c]: round(sum(v[0] for k2, v in flows.items() if k2[4] == c) / 1e9, 2) for c in range(C)})
fl = pd.DataFrame([(*k2, *v) for k2, v in flows.items()], columns=["o", "d", "ao", "ad", "c", "t", "v"])
# keep the flows that carry 98.5 % of tonnes and 98.5 % of value; scale the rest back in per class
keep = np.zeros(len(fl), bool)
for col in "tv":
    for c in range(C):
        m = (fl.c == c).values; o = np.argsort(-fl[col].values * m); cs = np.cumsum(fl[col].values[o] * m[o]); keep[o[: np.searchsorted(cs, .985 * cs[-1])]] = True
tot = fl.groupby("c").t.sum(); fl = fl[keep].copy(); fl["t"] *= fl.c.map(tot / fl.groupby("c").t.sum())
fl = fl.sort_values("t", ascending=False)
print("flows", len(fl))
np.concatenate([fl[["o", "d", "ao", "ad", "c"]].values.astype("<i4").T.ravel().view("<f4"), fl[["t", "v"]].values.astype("<f4").T.ravel()]).tofile(f"{OUT}/data/flows.bin")
sea = np.where(sh_den > 0, sh_num / np.maximum(sh_den, 1e-9), 0)
sea.astype("<f4").tofile(f"{OUT}/data/seashare.bin")

pop = {x["countryiso3code"]: x["value"] for x in json.load(open(f"{RAW}/wb/SP.POP.TOTL.json"))[1]}
pops = np.zeros(R)
for iso in ne:
    pops[aof(iso)] += pop.get(iso) or {"TWN": 23.4e6}.get(iso, 0)
def info(a):
    if a == "ROW": return dict(id=a, name="Rest of world", lon=160, lat=-10)
    if a in GN: return dict(id=a, name=GN[a][0], lon=GN[a][1], lat=GN[a][2])
    return dict(id=a, name={"TWN": "Taiwan", "USA": "United States"}.get(a) or ne[a]["NAME"], lon=ne[a]["LABEL_X"], lat=ne[a]["LABEL_Y"])
pw = json.load(open(f"{RAW}/pw/daily.json"))["features"]; pw = pd.DataFrame([{k3.lower(): v3 for k3, v3 in f["attributes"].items()} for f in pw])
pw["ym"] = pw.year * 100 + pw.month
hist = {n2: dict(ym=x.ym.tolist(), n=x.n_total.round(1).tolist(), cap=(x.capacity / 1e6).round(2).tolist()) for n2, x in pw.sort_values("ym").groupby("portname")}
json.dump(dict(year=2023, sectors=[s[0] for s in SECTORS], nGoods=N_GOODS, classes=CLASSES,
               areas=[dict(**info(a), pop=float(pops[i])) for i, a in enumerate(AREAS)], areaOf={iso: aof(iso) for iso in ne},
               gateways=[dict(name=x["name"], iso=x["iso"], area=aof(x["iso"]), lon=x["lon"], lat=x["lat"], node=x["node"], calls=x["calls"], w=x["w"]) for x in G],
               sectorClass=sc.values.round(4).tolist(), tonnesPerK=ton.reindex(range(N_GOODS)).round(4).tolist(), nFlows=len(fl), portwatch=hist),
          open(f"{OUT}/data/world.json", "w"), separators=(",", ":"))
