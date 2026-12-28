"""Quay positions for every port and the location and size of large cities. Writes public/data/places.json."""
import json, math, os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import box, shape
from shapely.strtree import STRtree

RAW = Path(os.environ.get("ATLAS_RAW", Path(__file__).parent / "raw"))
OUT = Path(__file__).parent.parent / "public" / "data"
load = lambda p: json.load(open(p, encoding="utf8"))

polys = [q for f in load(RAW / "ne/ne_10m_land.geojson")["features"] for g in [shape(f["geometry"])] for q in getattr(g, "geoms", [g])]
tree = STRtree(polys)
KM, N, R = 0.5, 240, 60  # a window of 120 km around each port at 500 m


def land(lon, lat):
    dy = R / 110.57; dx = dy / max(0.2, math.cos(math.radians(lat)))
    im = Image.new("1", (N, N)); d = ImageDraw.Draw(im); win = box(lon - dx, lat - dy, lon + dx, lat + dy)
    P = lambda r: [((x - lon + dx) / (2 * dx) * N, (lat + dy - y) / (2 * dy) * N) for x, y in r.coords]
    for i in tree.query(win):
        c = polys[i].intersection(win)
        for q in getattr(c, "geoms", [c]):
            if q.geom_type == "Polygon" and not q.is_empty:
                d.polygon(P(q.exterior), fill=1)
                for h in q.interiors: d.polygon(P(h), fill=0)
    return np.asarray(im)


# the quay runs 24 km along the shore and 6 km inland; ships need open water for 8 km in front of it
along, off = np.meshgrid(np.arange(-12, 13, 2.0), np.concatenate([np.arange(-8, 0, 1.0), np.arange(1, 7, 1.0)]))
want = off > 0


def quay(lon, lat):
    m = land(lon, lat); edge = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
    y, x = np.nonzero(edge); best = (-9, 0, 0, 0)
    dist = np.hypot(x - N / 2, y - N / 2) * KM
    keep = dist < 45
    for a in np.radians(np.arange(0, 360, 10)):  # a: compass bearing of the sea
        sx, sy = math.sin(a), -math.cos(a)
        px = x[keep][:, None, None] + (-off * sx + along * -sy) / KM; py = y[keep][:, None, None] + (-off * sy + along * sx) / KM
        v = m[np.clip(py, 0, N - 1).astype(int), np.clip(px, 0, N - 1).astype(int)]
        s = (v == want).mean((1, 2)) - dist[keep] * 0.006
        if len(s) and s.max() > best[0]:
            i = int(s.argmax()); best = (float(s[i]), x[keep][i], y[keep][i], math.degrees(a))
    if best[0] < -1: return [lon, lat, 180, 0]
    dy = R / 110.57; dx = dy / max(0.2, math.cos(math.radians(lat)))
    return [round(lon - dx + (best[1] + 0.5) / N * 2 * dx, 3), round(lat + dy - (best[2] + 0.5) / N * 2 * dy, 3), round(best[3]), round(best[0], 2)]


ports = [quay(g["lon"], g["lat"]) for g in load(OUT / "world.json")["gateways"]]
cities = sorted(([round(p["longitude"], 3), round(p["latitude"], 3), round(p["pop_max"] / 1e6, 2)] for f in load(RAW / "ne/ne_10m_populated_places_simple.geojson")["features"] for p in [f["properties"]] if p["pop_max"] > 5e5), key=lambda c: -c[2])
json.dump({"ports": [p[:3] for p in ports], "cities": cities}, open(OUT / "places.json", "w"), separators=(",", ":"))
q = sorted(p[3] for p in ports); print(len(ports), "quays, fit", q[0], q[len(q) // 10], q[len(q) // 2], "|", len(cities), "cities", (OUT / "places.json").stat().st_size, "bytes")
