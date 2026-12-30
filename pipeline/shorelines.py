"""Signed shore distance for close views of the quays in places.json.

Uses the same Natural Earth land polygons as places.py. One 96 km window
per port, stored north first. Distances are clipped at four 500 m cells.
"""
import gzip
import json
import math
import os
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
RAW = Path(os.environ.get("ATLAS_RAW", HERE / "raw"))
DATA = HERE.parent / "public" / "data"
SIZE, KM, SCALE = 192, .5, 2


def edges():
    rows = []
    with open(RAW / "ne/ne_10m_land.geojson", encoding="utf8") as file:
        for feature in json.load(file)["features"]:
            g = feature["geometry"]
            for poly in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
                for ring in poly:
                    vertices = np.asarray(ring)[:, :2]
                    rows.append(np.column_stack((vertices[:-1], vertices[1:])))
    x, y, x1, y1 = np.vstack(rows).T
    valid = y1 != y
    return (np.minimum(y, y1)[valid], np.maximum(y, y1)[valid], x[valid], y[valid],
            (x1 - x)[valid] / (y1 - y)[valid])


def tile(lon, lat, lines):
    # Sample scanlines at double resolution, including interior rings. The
    # half-open latitude test counts vertices shared by two edges only once.
    size = SIZE * SCALE
    half = math.degrees(SIZE * KM / (2 * 6371))
    step = 2 * half / size
    lo, hi = lines[:2]
    keep = (hi > lat - half) & (lo < lat + half)
    lo, hi, x, y, slope = [a[keep] for a in lines]
    col = lon + (np.arange(size) + .5 - size / 2) * step / math.cos(math.radians(lat))
    col = (col + 180) % 360 - 180
    land = np.empty((size, size), dtype=bool)
    for row in range(size):
        north = lat + half - (row + .5) * step
        active = (lo <= north) & (hi > north)
        cuts = np.sort(x[active] + (north - y[active]) * slope[active])
        land[row] = np.searchsorted(cuts, col) % 2

    # A short distance field keeps coasts smooth with bilinear filtering.
    # Each step expands the boundary by one texel on either side.
    span = 4 * SCALE
    coast = land.copy()
    sea = ~land
    signed = np.where(land, .5, -.5).astype("float32")
    for _ in range(span - 1):
        for mask in (coast, sea):
            mask[1:] &= mask[:-1]
            mask[:-1] &= mask[1:]
            mask[:, 1:] &= mask[:, :-1]
            mask[:, :-1] &= mask[:, 1:]
        signed += coast
        signed -= sea
    values = signed.reshape(SIZE, SCALE, SIZE, SCALE).mean(axis=(1, 3))
    return np.rint(128 + values * 128 / span).clip(0, 255).astype("uint8").tobytes()


if __name__ == "__main__":
    lines = edges()
    with open(DATA / "places.json", encoding="utf8") as file:
        ports = json.load(file)["ports"]
    maps = b"".join(tile(lon, lat, lines) for lon, lat, _ in ports)
    target = DATA / "shorelines.bin"
    target.write_bytes(gzip.compress(maps, compresslevel=9, mtime=0))
    print(len(ports), "port windows,", target.stat().st_size, "bytes")
