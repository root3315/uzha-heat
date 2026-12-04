"""Uzbekistan as a whole from MODIS 1 km: each city's summer surface heat island, day and night, and two country images.

Uses the same 8-day MODIS composites, quality rules and summer period as pipeline/validate.py and pipeline/night.py
(Terra for the ~10:30 day, Aqua for the ~01:30 night), fetched once over the whole country in latitude bands.
Writes web/public/data/country.json, country-day.png and country-night.png.

Usage (from the project root):
    python -m pipeline.country
"""
import argparse
import hashlib
import json
import logging
import math
from pathlib import Path

import numpy as np
import shapely
from affine import Affine
from pyproj import Transformer
from rasterio.enums import Resampling
from rasterio.features import geometry_mask
from rasterio.warp import reproject, transform_bounds

from .uzha import boundary
from .uzha.cache import Cache
from .uzha.country import (COUNTRY_CITIES, ELEVATION_TOLERANCE_M, MIN_PIXELS, RING_BUILT_MAX, RING_INNER_M,
                           RING_OUTER_M, RING_WATER_MAX, URBAN_BUILT_MIN, CountryCity, block_share, class_breaks,
                           classify, edge_distance, heat_island, palette_png, select_ring, select_urban)
from .uzha.grid import WGS84, Raster, utm_crs_for
from .uzha.sources import modis
from .uzha.sources.dem import elevation
from .uzha.sources.landsat import PERIODS, Period
from .uzha.sources.worldcover import BUILT, WATER, land_cover
from .uzha.validation import pixel_centers
from .validate import CACHE_ROOT, DATA_DIR, _key

log = logging.getLogger("uzha")

FORMAT = "uzha-country-1"
PERIOD = PERIODS[0]  # June–August 2023–2025, as the city maps
PERIOD_EN = "June–August 2023–2025"
WINTER_PERIOD = Period(
    (2023, 2024, 2025), (12, 2), "декабрь–февраль 2023/24–2025/26"
)
WINTER_PERIOD_EN = "December–February 2023/24–2025/26"
PRODUCT = "MODIS MOD11A2/MYD11A2 v061"
BORDER_ID = "uzbekistan"
BORDER_SOURCE = ("geoBoundaries gbOpen UZB ADM0 (simplified; OpenStreetMap data, ODbL), "
                 "pipeline/boundaries/uzbekistan.geojson")
FETCH_MARGIN_DEG = 0.4  # MODIS is fetched a little past the border so the rings of border cities stay whole
LATITUDE_BANDS = 3  # the country is fetched in this many bands to keep the composites' memory small
WINDOW_M = 35000.0  # half-size of the window each city is analysed in
WORLDCOVER_FACTOR = 10  # WorldCover sampled 10 x 10 per MODIS pixel (~93 m)
IMAGE_STEP_DEG = 0.01
LAYERS = {"day": ("terra", "day"), "night": ("aqua", "night")}  # image/heat island -> (platform, band)
OVERPASS = {"day": "10:30", "night": "01:30"}

METHOD = (
    f"Land surface temperature is the per-pixel median of MODIS 8-day 1 km composites (MOD11A2 Terra by day, ~10:30; "
    f"MYD11A2 Aqua by night, ~01:30) over June–August 2023–2025, using pixels of good quality or of other quality "
    f"with an LST error of at most 2 K, and only pixels with at least {modis.MIN_COMPOSITES} such composites. "
    f"Urban pixels are 1 km MODIS pixels whose centre lies inside the city's administrative boundary "
    f"(OpenStreetMap) and whose ESA WorldCover 2021 built-up share is at least {URBAN_BUILT_MIN:g}. The rural reference "
    f"is a ring {RING_INNER_M / 1000:g}–{RING_OUTER_M / 1000:g} km from the urban edge (distance to the nearest urban "
    f"pixel centre less half a pixel) of pixels with a built-up share below {RING_BUILT_MAX:g}, an open-water share of "
    f"at most {RING_WATER_MAX:g} and a Copernicus DEM elevation within ±{ELEVATION_TOLERANCE_M:g} m of the urban "
    f"median, so that both sides lie at a similar height. The surface heat island is the median urban LST minus the "
    f"median ring LST, by day and by night separately; a side with fewer than {MIN_PIXELS} valid pixels gives no value."
)
METHOD_RU = (
    f"Температура поверхности — медиана по пикселю 8-дневных композитов MODIS 1 км (MOD11A2 Terra днём, ~10:30; "
    f"MYD11A2 Aqua ночью, ~01:30) за июнь–август 2023–2025 гг.; берутся пиксели хорошего качества или «другого» "
    f"качества с ошибкой LST не более 2 K и только те, где таких композитов не меньше {modis.MIN_COMPOSITES}. "
    f"Городские пиксели — пиксели MODIS 1 км, центр которых лежит внутри административной границы города "
    f"(OpenStreetMap), а доля застройки по ESA WorldCover 2021 не меньше {URBAN_BUILT_MIN:g}. "
    f"Загородный эталон — кольцо {RING_INNER_M / 1000:g}–{RING_OUTER_M / 1000:g} км от края застройки (расстояние "
    f"до центра ближайшего городского пикселя минус полпикселя) из пикселей с долей застройки меньше "
    f"{RING_BUILT_MAX:g}, долей открытой воды не больше {RING_WATER_MAX:g} и высотой по Copernicus DEM в пределах "
    f"±{ELEVATION_TOLERANCE_M:g} м от медианы городских пикселей, чтобы обе стороны лежали на схожей высоте. "
    f"Остров тепла — медиана LST города минус медиана LST кольца, отдельно днём и ночью; если на одной из сторон "
    f"меньше {MIN_PIXELS} пикселей с данными, значения нет."
)


def border():
    outline = boundary.load(BORDER_ID)
    if outline is None:
        raise FileNotFoundError(f"no country outline: pipeline/boundaries/{BORDER_ID}.geojson")
    return outline


def fetch_bbox(outline) -> tuple:
    west, south, east, north = outline.bounds
    m = FETCH_MARGIN_DEG
    return round(west - m, 4), round(south - m, 4), round(east + m, 4), round(north + m, 4)


def country_lst(bbox: tuple, platform: str, period: Period = PERIOD) -> modis.ModisLst:
    """Summer composites over the whole box, fetched (and cached) band by band and stitched on the MODIS grid."""
    raster = modis.modis_raster(bbox)
    cache = Cache(CACHE_ROOT / f"modis_{BORDER_ID}_{_key(bbox, period)}")
    arrays = {name: np.full(raster.shape, np.nan, np.float32) for name in ("day", "night")}
    counts = {name: np.zeros(raster.shape, np.int64) for name in ("day", "night")}
    composites = 0
    west, south, east, north = bbox
    edges = np.linspace(south, north, LATITUDE_BANDS + 1)
    for i in range(LATITUDE_BANDS):
        band_bbox = (west, round(float(edges[i]), 4), east, round(float(edges[i + 1]), 4))
        part = cache.get_or_compute(f"mod11a2_{platform}_band{i}_of{LATITUDE_BANDS}",
                                    lambda b=band_bbox, p=period: modis.summer_lst(b, p, platform))
        row0, col0 = _offset(raster, part.raster)
        rows, cols = part.raster.shape
        target = (slice(row0, row0 + rows), slice(col0, col0 + cols))
        for name in arrays:
            values = getattr(part, name)
            gap = np.isnan(arrays[name][target])
            arrays[name][target][gap] = values[gap]
            counts[name][target] = np.maximum(counts[name][target], getattr(part, f"{name}_count"))
        composites = max(composites, part.composites)
    return modis.ModisLst(raster=raster, day=arrays["day"], night=arrays["night"], day_count=counts["day"],
                          night_count=counts["night"], composites=composites)


def _offset(outer: Raster, inner: Raster) -> tuple:
    """Row and column of `inner`'s first pixel in `outer` (both on the global MODIS grid)."""
    col = round((inner.transform.c - outer.transform.c) / modis.PIXEL_M)
    row = round((outer.transform.f - inner.transform.f) / modis.PIXEL_M)
    if row < 0 or col < 0 or row + inner.shape[0] > outer.shape[0] or col + inner.shape[1] > outer.shape[1]:
        raise ValueError("window outside the fetched MODIS area")
    return row, col


def city_outline(city: CountryCity):
    outline = boundary.load(city.id)
    if outline is None:
        raise FileNotFoundError(f"no boundary for {city.id}: pipeline/boundaries/{city.id}.geojson")
    return outline


def city_window(city: CountryCity) -> tuple:
    lon, lat = city.center
    dlat = WINDOW_M / 111_320.0
    dlon = WINDOW_M / (111_320.0 * math.cos(math.radians(lat)))
    return lon - dlon, lat - dlat, lon + dlon, lat + dlat


def city_inputs(city: CountryCity, raster: Raster) -> dict:
    """WorldCover built-up and water shares and mean elevation on the city's MODIS pixels (cached)."""
    spec = repr((raster.transform, raster.shape, WORLDCOVER_FACTOR))
    cache = Cache(CACHE_ROOT / f"country_{city.id}_{hashlib.sha1(spec.encode()).hexdigest()[:8]}")
    query_bbox = transform_bounds(modis.SINUSOIDAL, WGS84, *raster.bounds, densify_pts=21)
    fine = Raster(crs=raster.crs, transform=raster.transform * Affine.scale(1 / WORLDCOVER_FACTOR),
                  shape=(raster.shape[0] * WORLDCOVER_FACTOR, raster.shape[1] * WORLDCOVER_FACTOR))
    classes = cache.get_or_compute("worldcover", lambda: land_cover(query_bbox, fine))
    height = cache.get_or_compute("elevation", lambda: elevation(query_bbox, raster))
    return {"built": block_share(classes, WORLDCOVER_FACTOR, BUILT),
            "water": block_share(classes, WORLDCOVER_FACTOR, WATER),
            "elevation": height}


def analyse_city(city: CountryCity, products: dict) -> dict:
    raster = modis.modis_raster(city_window(city))
    row0, col0 = _offset(products["terra"].raster, raster)
    window = (slice(row0, row0 + raster.shape[0]), slice(col0, col0 + raster.shape[1]))
    inputs = city_inputs(city, raster)

    px, py = pixel_centers(raster.transform, raster.shape)
    lon, lat = Transformer.from_crs(modis.SINUSOIDAL, WGS84, always_xy=True).transform(px, py)
    x, y = Transformer.from_crs(WGS84, utm_crs_for(*city.center), always_xy=True).transform(lon, lat)

    urban = select_urban(inputs["built"], shapely.contains_xy(city_outline(city), lon, lat))
    ring = select_ring(inputs["built"], inputs["water"], inputs["elevation"], urban,
                       edge_distance(x, y, urban, modis.PIXEL_M))
    result, reasons = {}, []
    for layer, (platform, band) in LAYERS.items():
        lst = getattr(products[platform], band)[window]
        if not urban.any():
            value, reason = None, (f"no 1 km pixel inside the city boundary with built-up share "
                                   f">= {URBAN_BUILT_MIN:g}")
        else:
            value, reason = heat_island(lst, urban, ring)
        result[layer] = value
        if reason:
            reasons.append(f"{layer}: {reason}")
    log.info("%s: %d urban, %d ring pixels; day %s, night %s", city.id, urban.sum(), ring.sum(),
             result["day"] and result["day"]["suhi"], result["night"] and result["night"]["suhi"])
    return {
        "id": city.id, "name": city.name, "nameEn": city.name_en, "region": city.region, "regionEn": city.region_en,
        "center": [city.center[0], city.center[1]], "regionalCentre": city.regional_centre,
        "day": result["day"], "night": result["night"],
        "reason": _merge_reasons(reasons),
        "detail": (DATA_DIR / f"{city.id}.json").exists(),
    }


def _merge_reasons(reasons: list):
    if not reasons:
        return None
    if len(reasons) == 2 and reasons[0].split(": ", 1)[1] == reasons[1].split(": ", 1)[1]:
        return reasons[0].split(": ", 1)[1]
    return "; ".join(reasons)


def image_grid(outline) -> tuple:
    """(transform, shape, bounds) of the plain lon/lat grid covering the border, snapped outward to IMAGE_STEP_DEG."""
    west, south, east, north = outline.bounds
    step = IMAGE_STEP_DEG
    west, south = math.floor(west / step) * step, math.floor(south / step) * step
    east, north = math.ceil(east / step) * step, math.ceil(north / step) * step
    cols, rows = round((east - west) / step), round((north - south) / step)
    bounds = [round(west, 4), round(south, 4), round(west + cols * step, 4), round(south + rows * step, 4)]
    return Affine(step, 0.0, bounds[0], 0.0, -step, bounds[3]), (rows, cols), bounds


def country_image(values: np.ndarray, source: Raster, outline, path: Path) -> dict:
    """Write the layer as a coloured PNG on the lon/lat grid, transparent outside the border; return its entry."""
    transform, shape, bounds = image_grid(outline)
    out = np.full(shape, np.nan, np.float32)
    reproject(source=values.astype(np.float32), destination=out, src_transform=source.transform, src_crs=source.crs,
              src_nodata=np.nan, dst_transform=transform, dst_crs=WGS84, dst_nodata=np.nan,
              resampling=Resampling.nearest)
    out[geometry_mask([outline], out_shape=shape, transform=transform)] = np.nan
    breaks = class_breaks(out)
    path.write_bytes(palette_png(classify(out, breaks)))
    log.info("written %s (%d x %d, %.0f kB), breaks %s", path, shape[1], shape[0], path.stat().st_size / 1024, breaks)
    return {"url": path.name, "bounds": bounds, "breaks": breaks}


def build(directory: Path = DATA_DIR, period: Period = PERIOD, period_en: str = PERIOD_EN,
          suffix: str = "", method: str = METHOD, method_ru: str = METHOD_RU) -> dict:
    outline = border()
    bbox = fetch_bbox(outline)
    products = {platform: country_lst(bbox, platform, period) for platform in modis.PLATFORMS}
    images = {}
    for layer, (platform, band) in LAYERS.items():
        entry = country_image(getattr(products[platform], band), products[platform].raster, outline,
                              directory / f"country-{layer}{suffix}.png")
        images[layer] = {**entry, "overpassLocal": OVERPASS[layer]}
    document = {
        "format": FORMAT, "product": PRODUCT, "period": period_en,
        "method": method, "methodRu": method_ru, "border": BORDER_SOURCE,
        "images": images,
        "cities": [analyse_city(city, products) for city in COUNTRY_CITIES],
    }
    path = directory / ("country-winter.json" if suffix == "-winter" else "country.json")
    path.write_text(json.dumps(document, ensure_ascii=False, indent=1, allow_nan=False) + "\n", encoding="utf-8")
    log.info("written %s", path)
    return document


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--winter", action="store_true")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    if args.winter:
        document = build(period=WINTER_PERIOD, period_en=WINTER_PERIOD_EN, suffix="-winter",
                         method=METHOD.replace("June–August 2023–2025", "December–February 2023/24–2025/26"),
                         method_ru=METHOD_RU.replace("июнь–август 2023–2025", "декабрь–февраль 2023/24–2025/26"))
    else:
        document = build()
    print(f"{'city':12s} {'day':>6s} {'night':>6s}  urban/ring px (day)  reason")
    for city in document["cities"]:
        day, night = city["day"], city["night"]
        print(f"{city['id']:12s} {day['suhi'] if day else '—':>6} {night['suhi'] if night else '—':>6}  "
              f"{(day or night or {}).get('urbanPixels', '-')}/{(day or night or {}).get('ringPixels', '-')}  "
              f"{city['reason'] or ''}")


if __name__ == "__main__":
    main()
