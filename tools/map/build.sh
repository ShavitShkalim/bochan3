#!/bin/bash
# בונה מחדש את התיקייה map/ מנתונים פתוחים: Overture Maps, Natural Earth ו-Terrain Tiles.
# צריך: python3 עם pyarrow shapely numpy pillow, ו-npx. מריצים מתוך תיקייה ריקה: bash <המאגר>/tools/map/build.sh
set -e
T="$(cd "$(dirname "$0")" && pwd)"; PY="${PY:-python3}"
mkdir -p ov ne build
NEAR=33.9,29.2,36.8,33.95; ALL=24,11,64,43
"$PY" "$T/fetch.py" divisions/type=division_area ov/area.parquet id,geometry,country,region,subtype,class,names,division_id $ALL "subtype=country|region|dependency" &
"$PY" "$T/fetch.py" divisions/type=division_area ov/sub.parquet id,geometry,country,region,subtype,class,names,division_id 33.9,29.2,36.8,34.0 "subtype=county|locality|region|macroregion|localadmin" &
"$PY" "$T/fetch.py" divisions/type=division ov/div.parquet id,geometry,country,region,subtype,class,names,population,cartography $ALL &
"$PY" "$T/fetch.py" transportation/type=segment ov/road.parquet id,geometry,subclass,class,names,routes $NEAR "class=motorway|trunk|primary|secondary" &
"$PY" "$T/fetch.py" base/type=water ov/water.parquet id,geometry,subtype,class,names $NEAR &
"$PY" "$T/dem.py" &
for f in ne_10m_rivers_lake_centerlines ne_10m_lakes ne_10m_roads; do
  curl -sf -o ne/$f.json "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/$f.geojson" &
done
wait
"$PY" "$T/areas.py"
npx -y mapshaper@0.6 build/areas.geojson -snap interval=0.00002 -clean gap-fill-area=0.6km2 sliver-control=0.8 \
  -simplify weighted variable interval='tol' keep-shapes -filter-islands min-area=1km2 \
  -each 'delete this.properties.tol; delete this.properties.min' -rename-layers areas \
  -o build/areas.json format=topojson quantization=1000000 force
"$PY" "$T/detail.py"; "$PY" "$T/places.py"; "$PY" "$T/relief.py"
echo "מוכן. מעתיקים את build/{areas,near,far,places,relief}.json ואת build/relief אל map/"
