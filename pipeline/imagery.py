"""Bakes the 3D look: satellite colour, displacement heights, clouds, country solids and close-ups of the straits."""
import json, math, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import shapely
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt, zoom
from shapely.geometry import shape, box
from common import RAW, OUT
Image.MAX_IMAGE_PIXELS = None
T = f"{OUT}/textures"
polys = lambda g: g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
# height code: 128 is sea level, square-root steps so that lowlands and shelves keep detail
code = lambda h: 128 + np.where(h < 0, -127 * np.sqrt(np.clip(-h / 8000, 0, 1)), 127 * np.sqrt(np.clip(h / 6500, 0, 1)))
u8 = lambda a: np.clip(np.round(a), 0, 255).astype("u1")
merc_y = lambda lat: (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2


def colour():
    im = Image.open(f"{RAW}/img2/bm.jpg").convert("RGB").resize((8192, 4096), Image.LANCZOS)
    im.save(f"{T}/colour-8k.webp", quality=84, method=4)
    im.resize((4096, 2048), Image.LANCZOS).save(f"{T}/colour-4k.webp", quality=86, method=4)
    return "colour"


def relief():
    im = Image.new("RGB", (8192, 8192))
    for x in range(32):
        for y in range(32):
            im.paste(Image.open(f"{RAW}/tiles/{x}-{y}.png").convert("RGB"), (x * 256, y * 256))
    a = np.asarray(im, dtype="f4"); m = gaussian_filter(a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768, 1.0, mode=("nearest", "wrap"))
    W, H = 4096, 2048; lat = np.clip(90 - (np.arange(H) + .5) * 180 / H, -85, 85)
    h = map_coordinates(m, [np.repeat((merc_y(lat) * 8192 - .5)[:, None], W, 1), np.repeat(((np.arange(W) + .5) * 2 - .5)[None], H, 0)], order=1, mode="nearest")
    Image.fromarray(u8(code(h))).save(f"{T}/relief-4k.webp", quality=92, method=4)
    return "relief"


def clouds():
    days = ["03-20", "03-26", "04-02", "04-06", "04-10", "04-15", "04-21"]
    a = np.stack([np.asarray(Image.open(f"{RAW}/img2/v-2024-{d}.jpg").convert("RGB"), dtype="f4").min(-1) for d in days])
    ground = gaussian_filter(np.sort(a, 0)[1], 2)  # nearly cloud-free: second darkest of seven days
    c = np.clip((a[4] - ground - 22) / np.maximum(205 - ground, 60), 0, 1)
    # sun glint on calm water is smooth, clouds are not
    rough = gaussian_filter(np.abs(c - gaussian_filter(c, 6)), 20); c = c * np.maximum(np.clip((rough - .008) / .035, 0, 1), np.clip((c - .6) / .25, 0, 1))
    lat = 90 - (np.arange(2048) + .5) * 180 / 2048
    fade = np.clip((lat + 66) / 10, 0, 1) * np.clip((76 - lat) / 14, 0, 1)
    c = c * fade[:, None]; k = 64; r = np.linspace(0, 1, k)[None]  # close the date line
    l = c[:, :k].copy(); c[:, :k] = l * (.5 + r / 2) + c[:, -k:][:, ::-1] * (.5 - r / 2); c[:, -k:] = c[:, -k:] * (1 - r / 2) + l[:, ::-1] * r / 2
    Image.fromarray(u8(c * 255)).save(f"{T}/clouds-4k.webp", quality=80, method=4)
    return "clouds"


def solids():
    """Every country as a triangulated cap plus outline, so it can be lifted out of the globe."""
    V, F, S = [], [], []; n = 0
    for i, f in enumerate(json.load(open(f"{RAW}/ne/ne_50m_admin_0_countries.geojson"))["features"]):
        g = shapely.make_valid(shape(f["geometry"]).simplify(.06)); parts = [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and p.area > .04]
        for p in parts:
            for r in [p.exterior, *p.interiors]:
                c = np.asarray(shapely.segmentize(r, 1.5).coords)[:, :2]; S.append(np.c_[c[:-1], c[1:], np.full(len(c) - 1, i + 1)])
            x0, y0, x1, y1 = p.bounds; q = 3
            for gx in range(math.floor(x0 / q), math.ceil(x1 / q)):
                for gy in range(math.floor(y0 / q), math.ceil(y1 / q)):
                    cell = p.intersection(box(gx * q, gy * q, gx * q + q, gy * q + q))
                    for part in shapely.get_parts(cell):
                        if part.geom_type != "Polygon" or part.area < 1e-5: continue
                        for t in shapely.get_parts(shapely.constrained_delaunay_triangles(part)):
                            c = np.asarray(t.exterior.coords)[:3, :2]; V.append(np.c_[c, [i + 1] * 3]); F.append([n, n + 1, n + 2]); n += 3
    V = np.concatenate(V); k = np.round(V * [180, 180, 1]).astype("i4"); u, inv = np.unique(k, axis=0, return_inverse=True); F = inv.reshape(-1)[np.array(F)]
    S = np.concatenate(S); S = np.round(S * [180, 180, 180, 180, 1]).astype("i2")
    with open(f"{OUT}/data/solids.bin", "wb") as o:
        o.write(np.array([len(u), len(F), len(S), 0], "<i4").tobytes()); o.write(F.astype("<u4").tobytes()); o.write(u.astype("<i2").tobytes()); o.write(S.astype("<i2").tobytes())
    return f"solids {len(u)} vertices, {len(F)} triangles, {len(S)} wall segments"


# canals are far narrower than a pixel, so they are drawn as a strip 0.045 degrees wide that a ship marker fits in
CANALS = {"suez": [(32.32, 31.32), (32.32, 31.25), (32.31, 30.7), (32.36, 30.35), (32.56, 29.93), (32.57, 29.85)], "panama": [(-79.92, 9.42), (-79.92, 9.35), (-79.875, 9.325), (-79.68, 9.1), (-79.53, 8.88), (-79.51, 8.82)]}

def patch(a):
    k, (lon, lat, s) = a; N = 1024; w = s / math.cos(math.radians(lat)); x0, y0, x1, y1 = lon - w / 2, lat - s / 2, lon + w / 2, lat + s / 2
    im = Image.open(f"{RAW}/patch/{k}.jpg").convert("RGB"); im.save(f"{T}/close/{k}.webp", quality=84, method=5)
    n = 256; lo = x0 + (np.arange(N) + .5) * w / N; la = y1 - (np.arange(N) + .5) * s / N; px = (lo + 180) / 360 * n; py = merc_y(la) * n
    ax, ay = int(px[0]), int(py[0]); bx, by = int(px[-1]), int(py[-1]); m = np.zeros(((by - ay + 1) * 256, (bx - ax + 1) * 256), "f4")
    for x in range(ax, bx + 1):
        for y in range(ay, by + 1):
            t = np.asarray(Image.open(f"{RAW}/patch/t/{x}-{y}.png").convert("RGB"), dtype="f4"); m[(y - ay) * 256:(y - ay + 1) * 256, (x - ax) * 256:(x - ax + 1) * 256] = t[..., 0] * 256 + t[..., 1] + t[..., 2] / 256 - 32768
    h = map_coordinates(m, [np.repeat(((py - ay) * 256 - .5)[:, None], N, 1), np.repeat(((px - ax) * 256 - .5)[None], N, 0)], order=1, mode="nearest"); h = gaussian_filter(h, .7)
    met = s / N * 111320; ex = np.where(h > 0, 7., 4.); dx, dy = np.gradient(h, axis=1) / met * ex, np.gradient(h, axis=0) / met * ex; l = np.sqrt(dx * dx + dy * dy + 1)
    M = Image.new("L", (4 * N, 4 * N), 0); d = ImageDraw.Draw(M); win = box(x0, y0, x1, y1); Q = lambda r: [((c[0] - x0) / w * 4 * N, (y1 - c[1]) / s * 4 * N) for c in r.coords]
    for f in json.load(open(f"{RAW}/ne/ne_10m_land.geojson"))["features"]:
        for p in shapely.get_parts(shape(f["geometry"])):
            if not p.intersects(win): continue
            for q in shapely.get_parts(shapely.make_valid(p).intersection(win)):
                if q.geom_type != "Polygon": continue
                d.polygon(Q(q.exterior), fill=1)
                for r in q.interiors: d.polygon(Q(r), fill=0)
    if k in CANALS:
        C = Image.new("L", M.size, 0); L = [((x - x0) / w * 4 * N, (y1 - y) / s * 4 * N) for x, y in CANALS[k]]; W = round(.045 / s * 4 * N)
        for D, v in ((d, 0), (ImageDraw.Draw(C), 1)):
            D.line(L, fill=v, width=W, joint="curve")
        c = gaussian_filter(np.asarray(C, dtype="f4").reshape(N, 4, N, 4).mean((1, 3)), 1); h = h * (1 - c) - 14 * c; dx, dy = dx * (1 - c), dy * (1 - c)
    b = np.asarray(M).astype(bool); sd = (distance_transform_edt(b) - distance_transform_edt(~b)).reshape(N, 4, N, 4).mean((1, 3)) / 4 if b.any() and not b.all() else np.full((N, N), 9. if b.all() else -9.)
    # four grey planes stacked: slope east, slope north, height, distance to the coast
    out = np.concatenate([(-dx / l * .5 + .5) * 255, (dy / l * .5 + .5) * 255, code(h), 128 + np.clip(sd, -8, 8) * 15.8])
    Image.fromarray(u8(out)).save(f"{T}/close/{k}-form.webp", quality=88, method=5)
    return k


if __name__ == "__main__":
    import os
    os.makedirs(f"{T}/close", exist_ok=True); P = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "patches.json")))
    with ProcessPoolExecutor(3) as ex:
        jobs = [ex.submit(f) for f in (colour, relief, clouds, solids)] + [ex.submit(patch, a) for a in P.items()]
        for j in jobs: print(j.result(), flush=True)
