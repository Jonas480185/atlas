"""Builds a visibility graph of great-circle sea legs around a buffered coastline.

Nodes are convex corners of the coastline buffered by ~20 km, surveyed channel points
through straits and canals, and gateway ports. Two nodes are joined when the great circle
between them stays clear of land. Shortest paths on such a graph are true shortest sea routes.
"""
import json
import pickle
import numpy as np
from numba import njit, prange
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, label
from shapely.geometry import shape, Polygon
from shapely.ops import unary_union
from common import RAW, OUT
from ports import gateways

W, H = 7200, 3600
CH = {  # surveyed channel centre lines (lon, lat)
    "suez": [(32.6, 31.75), (32.32, 31.25), (32.31, 30.7), (32.36, 30.35), (32.56, 29.93), (32.62, 29.55), (33.05, 28.85), (33.65, 28.0), (34.3, 27.3), (35.2, 26.2)],
    "panama": [(-80.0, 9.9), (-79.92, 9.35), (-79.68, 9.1), (-79.53, 8.88), (-79.45, 8.3), (-79.75, 7.1)],
    "mandeb": [(41.6, 14.9), (42.6, 13.7), (43.25, 12.72), (43.75, 12.35), (45.2, 12.05)],
    "gibraltar": [(-6.6, 35.9), (-5.6, 35.95), (-4.7, 36.02)],
    "bosporus": [(25.4, 39.6), (25.9, 40.0), (26.2, 40.05), (26.4, 40.2), (26.75, 40.42), (27.6, 40.72), (28.7, 40.9), (28.99, 41.0), (29.06, 41.12), (29.14, 41.25), (29.4, 41.6)],
    "malacca": [(94.9, 6.2), (97.4, 5.75), (99.7, 4.0), (101.0, 2.75), (102.15, 1.87), (103.2, 1.2), (103.75, 1.17), (104.1, 1.26), (104.6, 1.45), (105.3, 2.4)],
    "hormuz": [(53.2, 25.7), (54.6, 25.95), (55.8, 26.3), (56.5, 26.55), (56.95, 26.1), (57.2, 25.4), (58.8, 24.9)],
    "dover": [(-6.0, 48.95), (-2.6, 49.9), (0.2, 50.4), (1.45, 51.02), (2.0, 51.5), (3.0, 52.2)],
    "belts": [(7.6, 57.6), (10.7, 57.95), (11.3, 57.3), (11.5, 56.5), (11.0, 55.95), (10.9, 55.5), (11.0, 55.1), (11.0, 54.65), (12.1, 54.6), (13.6, 54.85)],
    "oresund": [(11.5, 56.5), (12.4, 56.25), (12.65, 56.04), (12.72, 55.8), (12.72, 55.45), (12.6, 55.25), (13.6, 54.85)],
    "kiel": [(8.2, 54.05), (8.9, 53.9), (9.5, 54.15), (10.0, 54.35), (10.3, 54.5), (11.0, 54.65)],
    "sunda": [(104.4, -6.7), (105.5, -6.05), (105.9, -5.75), (106.5, -5.2)],
    "lombok": [(115.7, -9.3), (115.75, -8.6), (115.9, -7.9)],
    "tsugaru": [(139.7, 41.0), (140.3, 41.3), (140.9, 41.5), (141.8, 41.6)],
    "kerch": [(36.4, 44.8), (36.55, 45.2), (36.65, 45.45), (37.2, 46.0)],
    "torres": [(140.9, -10.8), (142.2, -10.55), (143.3, -10.0), (145.0, -9.6)],
    "lawrence": [(-73.5, 45.55), (-71.2, 46.85), (-69.3, 48.1), (-66.5, 49.3), (-64.0, 49.4), (-61.5, 48.3), (-59.6, 47.6)],
    "finland": [(21.5, 59.1), (24.0, 59.65), (26.5, 60.0), (28.2, 60.0)],
    "seto": [(131.6, 32.9), (132.3, 33.8)],
    "yangtze": [(121.6, 31.4), (122.4, 31.0)],
    "thames": [(2.0, 51.5), (1.0, 51.55)],
}
# passages: lines whose crossing tags a leg. PortWatch name used for validation.
GATES = {
    "suez": ("Suez Canal", "Suez Canal", [(32.0, 30.55), (32.8, 30.55)]),
    "panama": ("Panama Canal", "Panama Canal", [(-80.1, 9.0), (-79.3, 9.25)]),
    "mandeb": ("Bab el-Mandeb", "Bab el-Mandeb Strait", [(44.4, 13.5), (42.0, 11.8)]),
    "hormuz": ("Strait of Hormuz", "Strait of Hormuz", [(56.2, 27.4), (56.2, 25.8)]),
    "malacca": ("Strait of Malacca", "Malacca Strait", [(101.8, 3.0), (101.3, 1.4)]),
    "gibraltar": ("Strait of Gibraltar", "Gibraltar Strait", [(-5.5, 36.3), (-5.5, 35.6)]),
    "bosporus": ("Bosporus", "Bosporus Strait", [(28.8, 41.12), (29.4, 41.12)]),
    "dover": ("Strait of Dover", "Dover Strait", [(1.1, 51.4), (1.8, 50.6)]),
    "danish": ("Danish straits", "Oresund Strait", [(8.8, 55.7), (13.6, 55.7)]),
    "taiwan": ("Taiwan Strait", "Taiwan Strait", [(118.6, 25.2), (121.2, 23.6)]),
    "luzon": ("Luzon Strait", "Luzon Strait", [(120.8, 22.3), (121.2, 18.3)]),
    "korea": ("Korea Strait", "Korea Strait", [(129.0, 35.6), (130.7, 33.4)]),
    "sunda": ("Sunda Strait", "Sunda Strait", [(105.4, -5.6), (106.1, -6.3)]),
    "lombok": ("Lombok Strait", "Lombok Strait", [(115.4, -8.55), (116.4, -8.55)]),
    "good_hope": ("Cape of Good Hope", "Cape of Good Hope", [(19.6, -34.2), (19.6, -58.0)]),
    "horn": ("Cape Horn", "Magellan Strait", [(-68.5, -54.0), (-68.5, -63.0)]),
    "florida": ("Yucatán Channel", "Yucatan Channel", [(-87.0, 21.2), (-84.6, 22.2)]),
}

feats = json.load(open(f"{RAW}/ne/ne_50m_land.geojson"))["features"]
im = Image.new("L", (W, H), 0); d = ImageDraw.Draw(im)
P = lambda c: ((c[0] + 180) * W / 360 - .5, (90 - c[1]) * H / 180 - .5)
polys = []
for f in feats:
    g = f["geometry"]
    for p in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
        q = Polygon([c[:2] for c in p[0]])
        if q.area > .02:  # islets under ~250 km2 are ignored by mask and nodes alike
            d.polygon([P(c) for c in p[0]], fill=1); polys.append(q)
for pts in CH.values():  # open the straits before finding the connected ocean
    d.line([P(p) for p in pts], fill=0, width=2)
raw = np.asarray(im).astype(bool)
# enclosed water (Caspian ring is a hole in NE land) and ice
raw[: int((90 - 73.5) * H / 180)] = True
raw[int((90 + 62) * H / 180):] = True
lab, _ = label(~raw)
raw = lab != lab[H // 2, 10]
raw |= False
lat = 90 - (np.arange(H) + .5) * 180 / H
dist = np.empty((H, W), "f4")  # km to land, computed per latitude band because the grid is anisotropic
ext = np.concatenate([raw[:, -400:], raw, raw[:, :400]], 1)
for b0 in range(0, H, 150):
    lo, hi = max(0, b0 - 60), min(H, b0 + 210)
    k = max(np.cos(np.radians(lat[min(b0 + 75, H - 1)])), .1) * 111.2 / 20
    dist[b0:b0 + 150] = distance_transform_edt(~ext[lo:hi], sampling=(111.2 / 20, k))[b0 - lo:b0 - lo + 150, 400:-400]
clear = dist > 8.0
# carve channels
for pts in CH.values():
    im = Image.fromarray(clear.astype("u1")); d = ImageDraw.Draw(im)
    d.line([P(p) for p in pts], fill=1, width=3)
    clear = np.asarray(im).astype(bool).copy()

lab, _ = label(clear)  # drop pockets cut off from the ocean
clear = lab == lab[H // 2, 10]
nodes, prv, nxt, kind = [], [], [], []
seen = {}
def add(p, a=None, b=None, k=0):
    q = (round(p[0], 3), round(p[1], 3))
    if q in seen:
        return seen[q]
    seen[q] = len(nodes); nodes.append(q); prv.append(a or q); nxt.append(b or q); kind.append(k)
    return seen[q]

forced = []
for pts in CH.values():
    ids = [add(p, k=1) for p in pts]
    forced += list(zip(ids, ids[1:]))
# buffered coastline corners, buffered in locally scaled coordinates
def buffered(p, km):
    c = np.clip(np.cos(np.radians(p.centroid.y)), .2, 1)
    s = Polygon(np.array(p.exterior.coords) * [c, 1]).buffer(km / 111.2, join_style=1, quad_segs=2)
    return Polygon(np.array(s.exterior.coords) / [c, 1], [np.array(h.coords) / [c, 1] for h in s.interiors])
big = [buffered(p.buffer(0) if not p.is_valid else p, 15) for p in polys if p.area > .02 and p.buffer(0).geom_type == "Polygon" and p.bounds[1] > -61]
u = unary_union([b.buffer(0) for b in big])
rings = []
for g in u.geoms:
    rings += [(g.exterior, 1)] + [(h, -1) for h in g.interiors]
for r, side in rings:
    c = np.array(r.simplify(.045).coords)[:-1]
    n = len(c)
    if n < 3:
        continue
    A = np.roll(c, 1, 0); B = np.roll(c, -1, 0)
    cr = (c[:, 0] - A[:, 0]) * (B[:, 1] - c[:, 1]) - (c[:, 1] - A[:, 1]) * (B[:, 0] - c[:, 0])
    turn = cr * (1 if r.is_ccw else -1) * side  # > 0 where the land bulges into the sea
    for i in range(n):
        x, y = c[i]
        if not (-60 < y < 73) or abs(x) > 179.9:
            continue
        gx, gy = int((x + 180) * W / 360) % W, int((90 - y) * H / 180)
        if clear[gy, gx] and turn[i] > 0:
            add((x, y), tuple(A[i]), tuple(B[i]), 0)
N0 = len(nodes)
G = gateways()
# snap ports to water
wy, wx = np.nonzero(clear)
port_snap = []
for g in G:
    gx, gy = (g["lon"] + 180) * W / 360, (90 - g["lat"]) * H / 180
    k = np.cos(np.radians(g["lat"]))
    x0, x1, y0, y1 = int(gx - 60), int(gx + 60), int(gy - 60), int(gy + 60)
    yy, xx = np.mgrid[max(y0, 0):y1, x0:x1]
    ok = clear[yy, xx % W]
    dd = np.where(ok, ((xx - gx) * k) ** 2 + (yy - gy) ** 2, 1e9)
    j = np.unravel_index(dd.argmin(), dd.shape)
    lo, la = (xx[j] + .5) * 360 / W - 180, 90 - (yy[j] + .5) * 180 / H
    port_snap.append((lo, la, float(np.sqrt(dd[j]) * 5.56)))
bad = [(g["name"], g["iso"], round(p[2])) for g, p in zip(G, port_snap) if p[2] > 60]
inland = [i for i, p in enumerate(port_snap) if p[2] > 500]  # Caspian ports have no ocean access
G = [g for i, g in enumerate(G) if i not in inland]; port_snap = [p for i, p in enumerate(port_snap) if i not in inland]
print("port snaps >60km:", bad)
sea_ids = [add((p[0], p[1]), k=2) for p in port_snap]
NODES = np.array(nodes); KIND = np.array(kind); PRV = np.array(prv); NXT = np.array(nxt)
print("nodes", len(NODES), "coast", (KIND == 0).sum())
ll = np.radians(NODES)
XYZ = np.stack([np.cos(ll[:, 1]) * np.cos(ll[:, 0]), np.cos(ll[:, 1]) * np.sin(ll[:, 0]), np.sin(ll[:, 1])], 1)


@njit(parallel=True, cache=True)
def visible(XYZ, clear, maxang):
    n = len(XYZ); H, W = clear.shape
    out = np.zeros((n, n), np.bool_)
    for i in prange(n):
        for j in range(i + 1, n):
            d = min(1.0, max(-1.0, XYZ[i, 0] * XYZ[j, 0] + XYZ[i, 1] * XYZ[j, 1] + XYZ[i, 2] * XYZ[j, 2]))
            o = np.arccos(d)
            if o > maxang or o < 1e-9:
                continue
            m = int(o / 0.0007) + 2  # 4.5 km samples
            so = np.sin(o); ok = True

            # coarse then fine for early exit
            for step in (32, 1):
                for q in range(0, m + 1, step):
                    t = q / m
                    a = np.sin((1 - t) * o) / so; b = np.sin(t * o) / so
                    x = a * XYZ[i, 0] + b * XYZ[j, 0]; y = a * XYZ[i, 1] + b * XYZ[j, 1]; z = a * XYZ[i, 2] + b * XYZ[j, 2]
                    gx = int((np.arctan2(y, x) / np.pi + 1) * .5 * W) % W
                    gy = int((.5 - np.arcsin(min(1.0, max(-1.0, z))) / np.pi) * H)
                    if not clear[gy, gx]:
                        ok = False; break
                if not ok:
                    break
            out[i, j] = ok
    return out


V = visible(XYZ, clear, 2.2)
I, J = np.nonzero(V)
print("visible legs", len(I))
def bearing(a, b):
    dl = np.radians(b[:, 0] - a[:, 0]); p, q = np.radians(a[:, 1]), np.radians(b[:, 1])
    y = np.sin(dl) * np.cos(q); x = np.cos(p) * np.sin(q) - np.sin(p) * np.cos(q) * np.cos(dl)
    return np.arctan2(y, x)
def tangent(i, j):  # both coastline neighbours on one side of the leg
    t = bearing(NODES[i], NODES[j]); a = np.sin(bearing(NODES[i], PRV[i]) - t); b = np.sin(bearing(NODES[i], NXT[i]) - t)
    return (KIND[i] != 0) | (a * b >= -.02)
keep = tangent(I, J) & tangent(J, I)
I, J = I[keep], J[keep]
E = {(min(a, b), max(a, b)) for a, b in zip(I.tolist(), J.tolist())} | {(min(a, b), max(a, b)) for a, b in forced}
E = np.array(sorted(E))
km = np.arccos(np.clip((XYZ[E[:, 0]] * XYZ[E[:, 1]]).sum(1), -1, 1)) * 6371.0
print("tangent legs", len(E))

# reattach harbours whose only legs were pruned, along unpruned visible legs
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
arc = lambda a, b: np.arccos(np.clip((XYZ[a] * XYZ[b]).sum(1), -1, 1)) * 6371.0
full = np.array(np.nonzero(V)).T; full = np.concatenate([full, np.array(forced)])
F = coo_matrix((arc(full[:, 0], full[:, 1]), (full[:, 0], full[:, 1])), shape=(len(NODES),) * 2).tocsr()
_, lab2 = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=F.shape), directed=False)
main = lab2 == np.bincount(lab2).argmax()
lost = [i for i in sea_ids if not main[i]]
D, Pm = dijkstra(F, directed=False, indices=lost, return_predecessors=True)
extra = set()
for r, i in enumerate(lost):
    if not np.isfinite(D[r][main]).any():  # sealed harbour basin: straight pilotage leg to the nearest sea node
        t = np.where(main, arc(np.full(len(NODES), i), np.arange(len(NODES))), np.inf).argmin()
        extra.add((min(i, t), max(i, t))); print("pilotage", G[sea_ids.index(i)]["name"], NODES[t]); continue
    t = np.where(main, D[r], np.inf).argmin()
    while t != i:
        p = Pm[r, t]; extra.add((min(p, t), max(p, t))); t = p
E = np.array(sorted({tuple(e) for e in E.tolist()} | {(int(a), int(b)) for a, b in extra}))
km = arc(E[:, 0], E[:, 1])
print("reattached", len(lost))

# gate crossing: great circle crosses the short gate arc
def cross_tag(a, b, g0, g1):
    n1 = np.cross(a, b); n2 = np.cross(g0, g1)
    s1 = (n2 * a).sum(-1) * (n2 * b).sum(-1) < 0
    s2 = (n1 * g0).sum(-1) * (n1 * g1).sum(-1) < 0
    mid = a + b; return s1 & s2 & ((mid * (g0 + g1)).sum(-1) > 0)
vec = lambda p: np.array([np.cos(np.radians(p[1])) * np.cos(np.radians(p[0])), np.cos(np.radians(p[1])) * np.sin(np.radians(p[0])), np.sin(np.radians(p[1]))])
mask = np.zeros(len(E), "u4")
for gi, (gid, (_, _, seg)) in enumerate(GATES.items()):
    pts = [vec(p) for p in seg]
    if gid == "good_hope":  # long line: subdivide so great circles stay on the meridian
        pts = [vec((19.6, la)) for la in np.linspace(-34.2, -62, 12)]
    hit = np.zeros(len(E), bool)
    for g0, g1 in zip(pts, pts[1:]):
        hit |= cross_tag(XYZ[E[:, 0]], XYZ[E[:, 1]], g0, g1)
    mask[hit] |= 1 << gi
    print(gid, hit.sum(), end="; ")
print()

# keep only legs that lie on some shortest path under any relevant closure
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
names = list(GATES)
bit = lambda *n: sum(1 << names.index(x) for x in n)
combos = [[], ["suez"], ["panama"], ["suez", "panama"], ["malacca"], ["malacca", "sunda"], ["malacca", "sunda", "lombok"], ["mandeb"], ["hormuz"], ["gibraltar"],
          ["taiwan"], ["taiwan", "luzon"], ["dover"], ["danish"], ["good_hope"], ["good_hope", "suez"], ["bosporus"], ["korea"], ["florida"], ["horn"], ["panama", "horn"],
          ["gibraltar", "suez"], ["suez", "panama", "malacca"], ["luzon"], ["sunda"], ["lombok"]]
used = np.zeros(len(E), bool); idx = {(a, b): k for k, (a, b) in enumerate(E.tolist())}
n = len(NODES); src = np.array(sea_ids + [i for i in range(N0) if KIND[i] == 1])
D0 = None
for c in combos:
    ok = (mask & bit(*c)) == 0
    A = coo_matrix((km[ok], (E[ok, 0], E[ok, 1])), shape=(n, n)).tocsr()
    D, Pm = dijkstra(A, directed=False, indices=src, return_predecessors=True)
    if D0 is None:
        D0 = D; print("unreachable gateways:", [G[i]["name"] for i in range(len(G)) if not np.isfinite(D[0, sea_ids[i]])])
    for r in range(len(sea_ids)):  # walk back from every gateway
        done = np.zeros(n, bool)
        for t in src:
            while Pm[r, t] >= 0 and not done[t]:
                done[t] = True; p = Pm[r, t]; used[idx[(min(p, t), max(p, t))]] = True; t = p
E, km, mask = E[used], km[used], mask[used]
live = np.unique(E); remap = -np.ones(n, int); remap[live] = np.arange(len(live))
print("final nodes", len(live), "legs", len(E))
for g, s in zip(G, sea_ids):
    g["node"] = int(remap[s])
pickle.dump(dict(nodes=NODES[live], edges=remap[E], km=km, mask=mask, gateways=G), open(f"{RAW}/network.pkl", "wb"))
json.dump(dict(nodes=NODES[live].round(3).ravel().tolist(), edges=remap[E].ravel().tolist(), km=km.round(1).tolist(), mask=mask.tolist(),
               passages=[dict(id=k, name=v[0], pw=v[1], lon=round(np.mean([p[0] for p in v[2]]), 2) if k != "good_hope" else 19.0,
                              lat=round(np.mean([p[1] for p in v[2]]), 2) if k != "good_hope" else -36.0) for k, v in GATES.items()]),
          open(f"{OUT}/data/network.json", "w"), separators=(",", ":"))
def show(a, b, closed=()):
    i = next(k for k, g in enumerate(G) if g["name"].startswith(a)); j = next(k for k, g in enumerate(G) if g["name"].startswith(b))
    ok = (mask & bit(*closed)) == 0; m = len(live)
    A = coo_matrix((km[ok], (E_[ok, 0], E_[ok, 1])), shape=(m, m)).tocsr()
    return dijkstra(A, directed=False, indices=G[i]["node"])[G[j]["node"]] / 1.852
E_ = remap[E]
for q in [("Shanghai", "Rotterdam"), ("Shanghai", "Rotterdam", ("suez",)), ("Singapore", "Rotterdam"), ("Singapore", "Rotterdam", ("suez",)), ("Shanghai", "Los Angeles"), ("Shanghai", "New York"), ("Ras Tanura", "Rotterdam", ("suez",)), ("Santos", "Shanghai")]:
    try: print(q, round(show(*q)), "nm")
    except StopIteration: print("no gateway", q)
