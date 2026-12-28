#!/usr/bin/env bash
# Downloads every raw source into $ATLAS_RAW (default pipeline/raw, git-ignored, ~1.2 GB).
set -euo pipefail
R="${ATLAS_RAW:-$(dirname "$0")/raw}"; mkdir -p "$R"/{baci/x,ne,img,pw,io,wb,tiles}; cd "$R"
c() { curl -fsSL --retry 3 "$@"; }
# CEPII BACI, HS22 revision, release 2025-01
c -o baci/baci.zip https://www.cepii.fr/DATA_DOWNLOAD/baci/data/BACI_HS22_V202501.zip & 
# OECD ICIO 2026 edition, reference year 2023, repackaged on Zenodo
c -o io/icio2023.rds "https://zenodo.org/api/records/25008797/files/ICIO2026_2023.rds/content" &
# NASA Black Marble 2016
c -o img/night.jpg https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg &
for f in ne_50m_admin_0_countries ne_50m_land ne_50m_admin_0_boundary_lines_land ne_10m_populated_places_simple; do
  c -o "ne/$f.geojson" "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/$f.geojson" & done
for i in SP.POP.TOTL NE.TRD.GNFS.ZS; do c -o "wb/$i.json" "https://api.worldbank.org/v2/country/all/indicator/$i?format=json&date=2023&per_page=400" & done
# IMF PortWatch
B="https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services"
for i in 1 2 3; do c -o "pw/ports$i.json" "$B/PortWatch_ports_database/FeatureServer/0/query?where=1%3D1&outFields=*&f=json&resultOffset=$(( (i-1)*1000 ))" & done
c -o pw/chokes.json "$B/PortWatch_chokepoints_database/FeatureServer/0/query?where=1%3D1&outFields=*&f=json" &
S='['; for f in n_total n_container n_tanker n_dry_bulk capacity; do S="$S{\"statisticType\":\"avg\",\"onStatisticField\":\"$f\",\"outStatisticFieldName\":\"$f\"},"; done; S="${S%,}]"
c -G -o pw/daily.json "$B/Daily_Chokepoints_Data/FeatureServer/0/query" --data-urlencode "where=1=1" -d "f=json&groupByFieldsForStatistics=portid,portname,year,month" --data-urlencode "outStatistics=$S" &
# Mapzen/AWS terrain tiles (SRTM, GMTED, ETOPO1), zoom 5
for x in $(seq 0 31); do for y in $(seq 0 31); do
  printf 'url = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/5/%s/%s.png"\noutput = "tiles/%s-%s.png"\n' $x $y $x $y; done; done > tiles.cfg
c --parallel --parallel-max 24 -K tiles.cfg &
wait
unzip -oq baci/baci.zip -d baci/x
