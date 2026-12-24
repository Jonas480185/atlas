"""Bakes globe textures: surface (normal xy + depth), night lights, country ids."""
import json
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates, gaussian_filter
from common import RAW, OUT
Image.MAX_IMAGE_PIXELS = None

W, H = 8192, 4096
im = Image.new("RGB", (8192, 8192))
for x in range(32):
    for y in range(32):
        im.paste(Image.open(f"{RAW}/tiles/{x}-{y}.png").convert("RGB"), (x * 256, y * 256))
a = np.asarray(im, dtype="f4")
merc = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
lat = np.radians(90 - (np.arange(H) + .5) * 180 / H)
ym = (1 - np.arcsinh(np.tan(np.clip(lat, -1.4835, 1.4835))) / np.pi) / 2 * 8192 - .5
h = map_coordinates(merc, [np.repeat(ym[:, None], W, 1), np.repeat(np.arange(W)[None], H, 0)], order=1, mode="nearest").astype("f4")
del a, merc
# normal: land slopes at true scale x exaggeration, sea floor softer
hs = gaussian_filter(h, .7, mode=("nearest", "wrap"))
exag = np.where(h > 0, 14.0, 5.0)
dx = (np.roll(hs, -1, 1) - np.roll(hs, 1, 1)) / (2 * 40075000 / W * np.maximum(np.cos(lat), .08)[:, None]) * exag
dy = np.gradient(hs, axis=0) / (20037500 / H) * exag
n = np.sqrt(dx * dx + dy * dy + 1)
nx, ny = -dx / n, dy / n
# blue channel: 0..127 ocean depth (sqrt), 128..255 land height (sqrt)
b = np.where(h < 0, 127 - 127 * np.sqrt(np.clip(-h / 8000, 0, 1)), 128 + 127 * np.sqrt(np.clip(h / 6500, 0, 1)))
rgb = np.stack([(nx * .5 + .5) * 255, (ny * .5 + .5) * 255, b], -1).round().clip(0, 255).astype("u1")
s = Image.fromarray(rgb)
s.save(f"{OUT}/textures/surface-8k.webp", quality=88, method=4)
s.resize((4096, 2048), Image.LANCZOS).save(f"{OUT}/textures/surface-4k.webp", quality=90, method=4)
nt = np.asarray(Image.open(f"{RAW}/img/night.jpg").convert("RGB").resize((W, H), Image.LANCZOS), dtype="f4")
lum = nt @ np.array([.5, .4, .1], "f4")
lum = np.clip((lum - 32) / 215, 0, 1) ** .85  # drop the blue moonlit base
s = Image.fromarray((lum * 255).astype("u1"))
s.save(f"{OUT}/textures/night-8k.webp", quality=82, method=4)
s.resize((4096, 2048), Image.LANCZOS).save(f"{OUT}/textures/night-4k.webp", quality=85, method=4)

# country ids (0 = sea), index order shared with geo.json
fs = json.load(open(f"{RAW}/ne/ne_50m_admin_0_countries.geojson"))["features"]
im = Image.new("L", (W, H), 0); d = ImageDraw.Draw(im)
polys = lambda g: g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
P = lambda r: [((c[0] + 180) * W / 360 - .5, (90 - c[1]) * H / 180 - .5) for c in r]
for i, f in enumerate(fs):
    for p in polys(f["geometry"]):
        d.polygon(P(p[0]), fill=i + 1)
for i, f in enumerate(fs):  # enclaves after their surroundings
    if f["properties"]["ADM0_A3"] in ("LSO", "SMR", "VAT", "SWZ", "GMB", "ARM", "AZE"):
        for p in polys(f["geometry"]):
            d.polygon(P(p[0]), fill=i + 1)
im.save(f"{OUT}/textures/ids-8k.png", optimize=True)
im.resize((4096, 2048), Image.NEAREST).save(f"{OUT}/textures/ids-4k.png", optimize=True)

lines = []
def push(r, kind):
    r = np.array([c[:2] for c in r])
    if len(r) > 1:
        lines.append([kind] + (r * 100).round().astype(int).ravel().tolist())
for f in json.load(open(f"{RAW}/ne/ne_50m_land.geojson"))["features"]:
    for p in polys(f["geometry"]):
        for r in p:
            push(r, 0)
for f in json.load(open(f"{RAW}/ne/ne_50m_admin_0_boundary_lines_land.geojson"))["features"]:
    g = f["geometry"]
    for l in (g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]):
        push(l, 1)
json.dump({"lines": lines, "countries": [[f["properties"][k] for k in ("ADM0_A3", "NAME", "LABEL_X", "LABEL_Y", "LABELRANK")] for f in fs]},
          open(f"{OUT}/data/geo.json", "w"), separators=(",", ":"))
print("textures ok", len(fs), len(lines))
