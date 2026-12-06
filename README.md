# UzHa: urban heat islands of Uzbek cities

**English** · [Русский](README.ru.md)

**Team:** UzHa · **Challenge:** Urban Heat Islands of Tashkent (Uzspace Hackathon 2026, GIS & AI)

**Live demo:** https://uzha.mydevbox.xyz

**How to view the demo** (two minutes):
1. Open https://uzha.mydevbox.xyz/map/tashkent and click any coloured place on the map.
2. In the panel on the right move the "What if" sliders: the city model recalculates that place.
3. Under the city's answer, "Where to plant first" lists five places, numbered on the map (open from the start on a wide
   screen; tap it on a phone). Each opens with its own "what if".

A map of summer surface overheating in Tashkent, with the same pipeline run on Samarkand, Bukhara, Namangan and Andijan (each city gets its own model). For every
200 × 200 m cell it shows how hot the surface is, which factors heat or cool that place and by how many degrees, and what
can be done there. "What if" sliders recompute the temperature of a place with the city's own model right in the browser,
"Where to plant first" ranks places by cooling × residents, and a 3D view colours about 660 thousand buildings
by the surface temperature under them.

![Landing page](docs/screenshots/00-landing.png)

## Results

Per city, from the published files in `web/public/data/` (made by `python -m pipeline.readme_table`):

<!-- results-table:start -->
| City | Model R², spatial CV | Model MAE, °C | Physics R² / MAE, °C | Heat island day / night, °C (MODIS 1 km) | Landsat scenes |
|---|---|---|---|---|---|
| Tashkent | 0.79 | 1.3 | 0.55 / 1.9 | +3.7 / +3.9 | 15 |
| Samarkand | 0.77 | 1.1 | — | +3.3 / +2.9 | 30 |
| Bukhara | 0.69 | 1.4 | — | +1.9 / +2.6 | 30 |
| Namangan | 0.85 | 1.1 | — | +4.2 / +2.9 | 27 |
| Andijan | 0.89 | 1.0 | — | +4.8 / +2.8 | 13 |
| Fergana | 0.84 | 1.2 | — | +0.8 / +1.9 | 21 |
| Qarshi | 0.73 | 0.9 | — | +2.1 / +3.7 | 30 |
| Nukus | 0.89 | 1.1 | — | +1.9 / +1.7 | 30 |
| Urgench | 0.88 | 0.9 | — | +6.9 / +2.7 | 30 |
| Termez | 0.91 | 0.9 | — | −8.5 / +0.6 | 30 |
| Navoiy | 0.85 | 1.3 | — | −5.1 / +2.1 | 18 |
| Jizzakh | 0.88 | 0.9 | — | +1.5 / +4.3 | 30 |
| Guliston | 0.73 | 1.2 | — | +1.8 / +2.2 | 30 |
| Nurafshon | 0.68 | 1.2 | — | +1.1 / +0.8 | 30 |

Model: XGBoost per city, 5 folds of held-out 2 km blocks. Physics: energy balance alone, out of fold, published only where R² inside the city reaches 0.4. Heat island: country view, median of urban MODIS pixels minus a rural ring 2–10 km out, about 10:30 and 01:30; the country view holds 20 cities.
<!-- results-table:end -->

Inside the city outline the surface is hotter in summer than in the ring around it:

| | Heat island | With a ring of 0.5 / 1 / 1.5 km | Mean surface inside the outline | Variance explained (R² on blocks the model never saw) |
|---|---|---|---|---|
| Tashkent | +1.8 °C | +1.3 / +1.5 / +1.8 °C | 43.9 °C | 79 % |
| Samarkand | +1.4 °C | +1.2 / +1.2 / +1.4 °C | 43.4 °C | 77 % |
| Bukhara | +3.1 °C | +2.9 / +3.0 / +3.1 °C | 42.7 °C | 69 % |

Heat island: median of the cells inside the outline minus the median of the ring around it. Its sign holds for every ring
width; its size grows with the width (Tashkent +1.3 → +1.8 °C from 0.5 to 1.5 km), and MODIS keeps rising out to 5 km in
Tashkent and Samarkand (Samarkand by day +1.6 → +3.0 °C). The 1.5 km ring is itself partly suburban, so a wider ring gives
more; a reference picked by rule gives less (below). The size depends on what the city is compared with; the sign does not.

The reference can also be picked by rule, as the team's theory notes ask: ring cells at the city's height (within 50 m), not
by water (200 m), not irrigated fields (NDVI above 0.45 with under 10 % built-up), not mostly bare ground. Against that
reference the island is +0.6 / +1.6 / +2.5 °C. Nearly all of Tashkent's drop comes from leaving out irrigated fields
(38.8 °C), the coolest surface around these oasis cities: against them the city stands out more, against dry land less.
The method page lists each rule's effect.

NDVI is the single strongest factor in all three cities; in Samarkand built-up land is close behind (37 % against 39 %
for vegetation and soil). Grouping correlated factors, vegetation and bare soil take 39–64 % of the
mean contribution inside the outline, built-up land 21–37 %. The hot places differ by city: dense building without trees in
Tashkent, open nearly unbuilt land in Samarkand, building mixed with bare ground in Bukhara.

Split the other way, by where the city's extra heat comes from: on average (means, so the parts add up) the surface inside
the outline is 1.4 / 1.4 / 2.9 °C warmer than its ring. Vegetation and soil account for +1.0 / +1.5 / +1.5 °C of it,
built-up land −0.1 / −0.8 / +0.9 °C, and +0.3 / +0.3 / +0.2 °C is left unexplained ("Other": the observed difference minus
the factors' sum, where the model misses the satellite; a remainder, not a heat source). The method page shows this per city.

This is the temperature of the surface itself at about 11:00, from satellite images, not the air temperature.

**Check against NASA MODIS** (1 km, same summers, Tashkent / Samarkand / Bukhara):

| | Overpass | Pattern, r | Mean difference, ours minus MODIS | RMSE |
|---|---|---|---|---|
| Terra (MOD11A2) | ~10:30, closer to Landsat's ~11:00 | 0.87 / 0.65 / 0.87 | +4.4 / +3.2 / +3.3 °C | 4.7 / 3.8 / 3.7 °C |
| Aqua (MYD11A2) | ~13:30 | 0.85 / 0.61 / 0.81 | +0.4 / −0.6 / −0.7 °C | 1.7 / 2.1 / 1.8 °C |

The main metric is r: it says whether we find the heat in the same places. The absolute level differs between the
products for known reasons: emissivity, Landsat's thermal band (100 m, delivered at 30 m) against 1 km MODIS, view angle
and time of day. Terra passes closest to Landsat's hour, so its +3 to +4 °C is the fair measure of the level difference;
Aqua's smaller one comes partly from its later, hotter overpass, not from closer agreement.

The pattern holds inside the city outline alone, so it is not just the contrast between city and countryside: on the
734 / 124 / 121 MODIS pixels within the outline r is 0.87 / 0.67 / 0.86 (Terra) and 0.85 / 0.61 / 0.78 (Aqua).

MODIS at 1 km also puts the city above its 1.5 km ring: by day +2.0 / +1.6 / +2.1 °C (Terra) and +2.3 / +2.0 / +2.5 °C
(Aqua), at night (Aqua, about 01:30) +2.4 / +1.2 / +1.8 °C. So Tashkent's +1.8 °C is not a Landsat artefact. In Samarkand
and Bukhara the night island is smaller than the day one.
Command: `PYTHONUTF8=1 python -m pipeline.validate --all --web`.

**How far to trust the model** (R² on held-out cells; Tashkent / Samarkand / Bukhara):

| Check | R² |
|---|---|
| XGBoost, held-out 2 km blocks (the published score) | 0.79 / 0.77 / 0.69 |
| the same, cells inside the city outline only | 0.80 / 0.78 / 0.68, MAE 1.3 / 1.0 / 1.4 °C |
| the same, cells in the 1.5 km ring only | 0.74 / 0.74 / 0.51 |
| XGBoost, held-out 1 km blocks | 0.80 / 0.80 / 0.71 |
| XGBoost, held-out 4 km blocks (the conservative figure) | 0.77 / 0.75 / 0.67 |
| XGBoost, 2 km blocks, no training cell within 400 m of a held-out one | 0.78 / 0.73 / 0.66 |
| XGBoost, random cells (not spatial, for contrast: optimistic) | 0.82 / 0.83 / 0.76 |
| Linear model, all factors, 2 km blocks | 0.67 / 0.55 / 0.60 |
| Linear model, NDVI only, 2 km blocks | 0.65 / 0.35 / 0.50 |

The published score (2 km blocks) loses 0.01–0.04 with a buffer and a little more with larger blocks, so neighbouring
cells do not carry it; the model adds 0.09–0.22 over a linear one. It is no weaker inside the city than in the
countryside around it, where the reader acts; its typical error there, 1.0–1.4 °C, is the size of many single changes
"what if" shows, so read those as a direction and an order of size. Command: `python -m pipeline.cv_check --all`
(published data only, under a minute).

**People in the heat.** About 313 thousand people in Tashkent, 55 thousand in Bukhara and about 7 thousand in Samarkand live
inside the outline on cells hotter than 48.1 / 45.6 / 47.0 °C, the hottest tenth of the whole map (city plus its 1.5 km ring).
Taking the hottest tenth of the city's own cells instead gives about 260, 27 and 5 thousand. In Samarkand the hottest cells
are mostly empty open land, hence the small figure. Population is the WorldPop 2025 model (census plus buildings), not a head count.

**Where to plant first.** The same greening on every inhabited 200 m cell: tree crowns plus grass and watering, that is
+20 percentage points of tree crown and +0.1 NDVI (never past the city's 95th percentile), run through the city model. The new
crowns take the place of bare ground first, then of built-up, so a cell's land-cover shares never pass 100 %. In Tashkent the
model gives the top five places a 2.5–4.7 °C cooler surface, for roughly 0.8–1.4 thousand residents each. The ranking is
cooling × residents, not how hot the cell is today. The first place, in Bektemir district, is a dense block (93 % built-up,
no tree cover, NDVI 0.24) at 45.5 °C, 1.6 °C above the mean inside the outline (43.9 °C), with about 780 residents. There: crowns only −1.3 °C,
NDVI only −3.7 °C, both −4.7 °C (surface 45.5 → 40.8 °C).

How much these figures rest on the one model that was fit: refit it 50 times on resamples of whole 2 km blocks of cells
and read the same planting at the same places. For Tashkent's five, 90 % of the refits give −3.0…−5.1, −2.2…−3.3,
−2.3…−3.4, −1.9…−3.0 and −2.0…−2.8 °C. The top place's −4.7 °C lies near the upper end (median −4.0 °C): it was picked
for being large, so read it as "about −4 °C". The site shows this range under each place. Command:
`python -m pipeline.plan_check --all` (published data only, about a minute).

On the surface most of it shows up as greenery (NDVI), not crowns. A survey of 30 green squares in Tashkent (Mukhamedjanov et al.,
2024) found crown area cools most and lawns barely; that study measured air at 1.5 m, between 12:00 and 15:00. We map the
surface at about 11:00: watered grass cools the surface by evaporation, crowns cool the air by shade. And ESA WorldCover
labels each 10 m pixel by its main class, so narrow rows of street trees can end up as built-up; their leaves then show
up in NDVI rather than in the tree share.

## How to use it

![Tashkent: isotherms and a cross-section](docs/screenshots/01-city.png)

- Colour means degrees only; isotherms every 2 °C.
- Click a place: its temperature, the main cause and the measure that fits this place.
- Line A–B draws a cross-section: the temperature profile and a band of causes under it (hatched).
- "People" shows residents as dots, and schools, kindergartens and clinics on the hottest cells. Colour stays temperature.
- "3D" tilts the map and raises the buildings, each coloured by the surface temperature under it.
- The satellite button lays the heat over a photo: our own cloud-free summer Sentinel-2 picture (10 m) shows at once,
  the sharper Esri photo loads over it. The land cover button shows what covers the ground (ESA WorldCover, 10 m:
  trees, grass, fields, buildings and roads, water) with the isotherms on top and each class's share of the city.
- "What if" on a place: more tree crown and greenery (NDVI), and, where built-up land or roads heat that place,
  less of them. The city model recomputes the surface temperature of that place. Sliders stay within what the city already has
  (5–95 % of cells); built-up can drop by at most 25 percentage points.
- "Where to plant first" on the city view: five places, numbered on the map; each opens with its own "what if".
- "Share" puts the place and the 3D view into the link. "Report" builds a printable page; city data downloads as CSV or GeoJSON, the map as it is on screen as PNG with a caption (city, layer, period, source).

| Where to plant first | What if, place 1 |
|---|---|
| ![Where to plant first: five places ranked by cooling × residents](docs/screenshots/02-plant-first.png) | ![What if: crowns +20 pp and NDVI +0.1 give −4.7 °C](docs/screenshots/03-what-if.png) |

| 3D buildings | On a phone |
|---|---|
| ![3D: buildings coloured by the surface temperature under them](docs/screenshots/04-3d.png) | <img src="docs/screenshots/05-mobile.png" width="300" alt="The map on a phone"> |

| Heat over the satellite photo | Land cover under the isotherms |
|---|---|
| ![The heat laid over the satellite photo: hot patches are roofs, rail yards and the airfield](docs/screenshots/06-satellite.jpg) | ![Land cover: buildings and roads grey, trees dark green, grass light green, water blue, with isotherms](docs/screenshots/07-cover.jpg) |

## Method

1. A 200 m grid in the city's UTM zone, the city outline from OpenStreetMap and a 1.5 km ring around it.
2. Land surface temperature: median of cloud-free Landsat 8/9 scenes (NASA/USGS, Collection 2 Level-2), June–August 2023–2025.
3. Factors: greenery (NDVI) and albedo from Sentinel-2; shares of trees, built-up and bare soil from ESA WorldCover;
   elevation from Copernicus DEM; roads, buildings and water from OpenStreetMap.
4. An XGBoost model per city. Accuracy is measured on whole 2 × 2 km blocks left out of training (spatial cross-validation).
5. The contribution of every factor in every cell, in °C, from SHAP.
6. Checks: the heat island with rings of 0.5 / 1 / 1.5 km, groups of correlated factors, NASA MODIS Terra and Aqua by day
   and by night.
7. Buildings for 3D: footprints from OpenStreetMap and Microsoft ML Building Footprints; height from OSM, otherwise modelled
   from shape, type, neighbours and GHSL Built-H. Mean error on held-out buildings: Tashkent 3.9 m, Samarkand 1.4 m, Bukhara 2.4 m.
8. Each city model is exported as compact JSON for "what if"; the browser evaluates it exactly as XGBoost does
   (difference below 0.00001 °C, tested). The factor contributions on the map come from the same model, so a cell's
   "what if" starts from the temperature its contributions add up to (within 0.004 °C, the rounding of the file).

More: [pipeline/README.md](pipeline/README.md), data format: [docs/data-contract.md](docs/data-contract.md),
why this matters: [docs/problem.md](docs/problem.md).

**Limitations.** Landsat passes at about 11:00; the night heat island is estimated only from MODIS at 1 km. Factor
contributions and "what if" show an association found by the model, not the result of an experiment. Most building heights
are modelled, so for a single house they are an estimate. Microsoft has no footprints for Bukhara, so only OSM buildings there.
Measure effects come from published studies, linked in the cards.

## Data sources

| Data | Source | Used for |
|---|---|---|
| Land surface temperature | [Landsat 8/9 Collection 2 Level-2](https://planetarycomputer.microsoft.com/dataset/landsat-c2-l2), NASA/USGS | target |
| NDVI, albedo | [Sentinel-2 L2A](https://planetarycomputer.microsoft.com/dataset/sentinel-2-l2a), ESA Copernicus | factors |
| Land cover | [ESA WorldCover 10 m](https://planetarycomputer.microsoft.com/dataset/esa-worldcover) | trees, built-up, bare soil; the map's Cover view |
| Elevation | [Copernicus DEM GLO-30](https://planetarycomputer.microsoft.com/dataset/cop-dem-glo-30) | factor |
| Roads, buildings, water, outlines, facilities | [OpenStreetMap](https://www.openstreetmap.org) | factors, map |
| Building footprints | [Microsoft ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | 3D |
| Building height | [GHSL Built-H](https://human-settlement.emergency.copernicus.eu/) | 3D height model |
| Population | [WorldPop](https://www.worldpop.org) 2025 | people in the heat, planting ranking |
| Validation | NASA MODIS [MOD11A2](https://lpdaac.usgs.gov/products/mod11a2v061/) (Terra) and [MYD11A2](https://lpdaac.usgs.gov/products/myd11a2v061/) (Aqua), day and night | check |
| Weather context | ERA5 (Copernicus) via [Open-Meteo](https://open-meteo.com) | wind, humidity, sun |
| Basemap | [OpenFreeMap](https://openfreemap.org) | map tiles |
| Satellite photo | own Sentinel-2 L2A summer median (`pipeline.photo`) and [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) over it | photo under the heat, on demand |

All sources are open; no API keys are needed.

### Why the map is not real-time

The heat map is measured, not simulated: every cell is Landsat 8/9 surface temperature. It cannot be live:

- Landsat passes over a city once every 8 days (8 and 9 together), always at about 11:00 local time.
- Clouds, haze and dust spoil many passes; only clear ones are used.
- The processed surface-temperature product (Collection 2 Level-2) is published days to weeks after the pass.
- One pass is noisy: a wind change or a watered field moves a cell by several degrees.

So the map is the median of all clear June–August passes of 2023–2025. The city panel names the number of passes and,
where the data has scene times, the date of the last one. That is a stable picture of where and why a city overheats,
which is what planting and shading decisions need; daily weather does not change it.

## Reproduce

One command rebuilds every published city, the country view, the checks and the site, in order, and stops at the first
failure. Each step it prints is an ordinary command that can be rerun alone.

```bash
pip install -r pipeline/requirements-lock.txt
python -m pipeline.all --dry-run         # print the plan, run nothing
python -m pipeline.all                   # everything; downloads only what pipeline/cache/ lacks
python -m pipeline.all --city andijan    # one city (repeat --city for more); no country view
python -m pipeline.all --skip-download   # no network: refit the browser models, checks, README table, site
python -m pipeline.all --buildings       # also the 3D buildings (large downloads)
```

Per city: map and model (`pipeline.run`), land cover, satellite photo, MODIS check, night layer; physics for Tashkent
(`pipeline.seb_check`, `pipeline.seb_export`); then the country view, the cross-validation and planting checks, the
pipeline tests, the table above, and `npm ci && npm test && npm run build` in `web/`. It sets `PYTHONUTF8=1` for every
step.

Cities at 200 m, as listed in `web/public/data/cities.json`: Tashkent, Samarkand, Bukhara, Namangan, Andijan. The
country view (https://uzha.mydevbox.xyz/uzbekistan) covers 20 cities from MODIS at 1 km. A published city that
`pipeline/uzha/cities.py` does not define is named in the plan as skipped. Live site: https://uzha.mydevbox.xyz.

## Run it

**Website** (static, no backend; Node 20+):

```bash
cd web
npm ci
npm run dev        # http://localhost:5173
npm test           # unit tests (Vitest), under a minute
npm run build      # output in web/dist
```

The city JSON files and models are already in `web/public/data/`, so the site runs without the pipeline. Building files
`.fgb` (about 140 MB) are not in git; without them 3D shows the basemap's buildings. To get them without running the
pipeline, download the published ones (from the project root, not from `web/`):

```bash
mkdir -p web/public/data/buildings
for c in tashkent samarkand bukhara; do
  curl -o web/public/data/buildings/$c.fgb https://uzha.mydevbox.xyz/data/buildings/$c.fgb
done
```

Commands are for bash or Git Bash. In PowerShell set `$env:PYTHONUTF8=1` and use `curl.exe`.

**Data pipeline** (Python 3.10+, no keys):

```bash
python -m venv .venv && source .venv/bin/activate     # Git Bash: .venv/Scripts/activate; PowerShell: .venv\Scripts\Activate.ps1
pip install -r pipeline/requirements-lock.txt         # the exact versions we ran; or requirements.txt
PYTHONUTF8=1 python -m pipeline.run --all              # map, model and model-<city>.json; or --city tashkent
PYTHONUTF8=1 python -m pipeline.validate --all --web   # MODIS check, night, rings
PYTHONUTF8=1 python -m pipeline.night --all            # night-<city>.json for the map (MODIS Aqua, 1 km)
PYTHONUTF8=1 python -m pipeline.buildings              # buildings for 3D (downloads OSM and Microsoft footprints)
python -m pytest pipeline/tests -q                     # unit tests, about a minute
```

The pipeline reads Landsat and Sentinel-2 from Microsoft Planetary Computer and caches every layer in `pipeline/cache/`.
The catalogue grows and is reprocessed over time, so a fresh full run can pick slightly different scenes and give numbers
a little off the published ones; the published JSON in `web/public/data/` is what the site and this README show.
A first run of Tashkent takes roughly 10–20 minutes, mostly Sentinel-2 reads; a rerun with the cache takes about a minute.
`pipeline.buildings` downloads the Geofabrik extract of Uzbekistan (~130 MB), Microsoft footprints (~45 MB per tile) and a
GHSL tile. Details: [pipeline/README.md](pipeline/README.md).

**Checking against data you hand us** (offline, seconds; reads `web/public/data/<city>.json`):

```bash
PYTHONUTF8=1 python -m pipeline.compare --city tashkent --points pipeline/examples/stations.csv   # lon/lat columns found by name
PYTHONUTF8=1 python -m pipeline.compare --city tashkent --raster their_lst.tif  # any CRS and resolution
```

`pipeline/examples/stations.csv` holds made-up values, only to show a file the command takes as it is (`;`, decimal
commas, a name column). Points go to the 200 m cell they fall in (the value column is found automatically, or `--value t_max`; `;` and
decimal commas are fine). A raster finer than our cells is averaged into each cell; a coarser one is compared at its own
pixels, our cells averaged into them. Kelvin is detected; `--scale` and `--offset` undo scaled integers. It prints
n, Pearson r, Spearman ρ, mean difference, RMSE and how much of our hottest 10 % is also in theirs, and writes
`pipeline/cache/compare-<city>-<file>.json`. For air temperature the difference is expected; r and the hottest-10 %
overlap say whether the heat is in the same places.

**Demo video** (2–3 minutes, up to 3:00, 1920 × 1080): the demo tour recorded in a real Chrome, between an intro and
an outro card, with English subtitles burned in and English and Russian subtitle tracks. Needs Chrome and ffmpeg with
libass (`--ffmpeg <path>` if it is not on PATH); a Chrome window opens while it records.

```bash
cd web
node scripts/record-demo.mjs                 # builds, serves, records -> <out>/uzha-demo.mp4, uzha-demo.en.srt, uzha-demo.ru.srt
node scripts/record-demo.mjs --lang ru       # the site in Russian -> uzha-demo-ru.mp4
node scripts/record-demo.mjs --dry-run       # the plan and planned subtitles, no browser
```

`--out <dir>` sets where the files go (default: a temp folder; the video is not kept in git), `--url` records a running
site instead of building, `--fallback` presses Next on a schedule for a tour that does not play itself, `--cap` is the
length limit in seconds (180; a longer tour is cut before the outro, with a warning), `--show-card` keeps the
tour's own card on screen (hidden by default: the subtitles carry its words). The Russian track of the English video
takes the Russian captions from `web/src/ui/tour.texts.ts` on the same timings; `--lang ru` records the site itself in
Russian. The burned-in subtitles are drawn by the browser in Onest on a rounded box and laid over the video. Every wait
(a stop settling, a city loading, a map drawing its heat) is cut out of the recording, the stretches either side
dissolving into each other; the subtitles follow the cut clock.

Hosting: [docs/deploy.md](docs/deploy.md).

## Dependencies

- **Pipeline:** Python 3.10+, numpy, pandas, scipy, rasterio, pyproj, shapely, pyogrio, pystac-client, planetary-computer,
  xgboost, scikit-learn, requests, pytest (`pipeline/requirements.txt`).
- **Web:** Node 20+, React 18, TypeScript 5.6, Vite 5, MapLibre GL 6, FlatGeobuf, d3-contour, Vitest (`web/package.json`).
- **Hosting:** nginx and Cloudflare Tunnel.

## AI use and our contribution

We used an AI coding assistant (Claude) throughout the project. It wrote a large part of the code in the pipeline and
the web app, the tests, the documentation and the UI text, and helped with the design of the site and the pitch deck.

The team set the direction and checked the results: which data to use (Landsat 8/9 surface temperature, Sentinel-2,
ESA WorldCover, OpenStreetMap, WorldPop), the 200 m grid, a model per city (XGBoost with SHAP contributions in °C),
scoring on held-out 2 km blocks, the comparison with NASA MODIS, and ranking planting by cooling × residents. We ran
the pipeline and the checks ourselves; every number in this README comes from the commands above and can be reproduced.

## Team

| Member | Role |
|---|---|
| Amira Mirbabaeva | Team leader, engineer |
| Oliya Bakhtiyorbekova | Physics researcher |
| Stepan Ionichev | Chief programmer |
| Maksim Salikhov | Programmer, engineer |
| Shokhina Samandarova | Engineer, researcher |

How we work with code and git: [CONTRIBUTING.md](CONTRIBUTING.md).
