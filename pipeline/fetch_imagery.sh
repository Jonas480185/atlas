#!/usr/bin/env bash
# Adds the imagery used by imagery.py to $ATLAS_RAW: Blue Marble, daily VIIRS mosaics for clouds, and close-ups.
set -euo pipefail
H="$(cd "$(dirname "$0")" && pwd)"; R="${ATLAS_RAW:-$H/raw}"; mkdir -p "$R"/{img2,patch/t}; cd "$R"
c() { curl -fsSL --retry 4 --max-time 120 "$@"; }
G='https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&FORMAT=image/jpeg'
[ -s img2/bm.jpg ] || c -o img2/bm.jpg https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-base/july/world.200407.3x21600x10800.jpg &
for d in 2024-03-20 2024-03-26 2024-04-02 2024-04-06 2024-04-10 2024-04-15 2024-04-21; do
  [ -s img2/v-$d.jpg ] || c -o img2/v-$d.jpg "$G&LAYERS=VIIRS_SNPP_CorrectedReflectance_TrueColor&TIME=$d&BBOX=-180,-90,180,90&WIDTH=4096&HEIGHT=2048" & done
[ -s ne/ne_10m_land.geojson ] || c -o ne/ne_10m_land.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson &
wait
python3 -I - "$H/patches.json" > patch/list.cfg <<'P'
import json, math, sys
G = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&FORMAT=image/jpeg&LAYERS=BlueMarble_NextGeneration'
seen = set(); n = 256
for k, (lon, lat, s) in json.load(open(sys.argv[1])).items():
    w = s / math.cos(math.radians(lat)); a, b, c, d = lon - w / 2, lat - s / 2, lon + w / 2, lat + s / 2
    print(f'url = "{G}&BBOX={a},{b},{c},{d}&WIDTH=1024&HEIGHT=1024"\noutput = "patch/{k}.jpg"')
    ty = lambda q: int((1 - math.asinh(math.tan(math.radians(q))) / math.pi) / 2 * n)
    for x in range(int((a + 180) / 360 * n), int((c + 180) / 360 * n) + 1):
        for y in range(ty(d), ty(b) + 1):
            if (x, y) not in seen:
                seen.add((x, y)); print(f'url = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/8/{x}/{y}.png"\noutput = "patch/t/{x}-{y}.png"')
P
c --parallel --parallel-max 16 -K patch/list.cfg
