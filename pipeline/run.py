"""Build heat-island data for the web app.

Usage (from the project root):
    python -m pipeline.run --city tashkent
    python -m pipeline.run --all
    python -m pipeline.run --city tashkent --only population   # enrich an existing <id>.json
    python -m pipeline.run --city tashkent --only weather
    python -m pipeline.run --all --only energy                 # needs weather at the overpass
    python -m pipeline.run --all --only model                  # refit model-<id>.json from <id>.json
"""
import argparse
import json
import logging
from pathlib import Path

import shapely

from .uzha import boundary, browser_model, energy, export, features, model, population, weather
from .uzha.cache import Cache
from .uzha.cities import CITIES, City, get_city
from .uzha.grid import Grid, half_size_deg
from .uzha.sources import osm, wiki

PIPELINE_DIR = Path(__file__).resolve().parent
DEFAULT_OUT = PIPELINE_DIR.parent / "web" / "public" / "data"
CACHE_ROOT = PIPELINE_DIR / "cache"
CELL_SIZE_M = 200.0

log = logging.getLogger("uzha")


def process_city(city: City, out_dir: Path, season: str = "summer") -> dict:
    bbox, area = boundary.city_extent(city)
    grid = Grid.from_bbox(bbox, CELL_SIZE_M)
    cache = Cache(CACHE_ROOT / f"{city.id}_{grid.key()}")
    log.info("%s: bbox %s, grid %dx%d cells in %s", city.id, tuple(round(v, 4) for v in bbox), grid.rows, grid.cols,
             grid.crs)

    table = features.build(city, grid, cache, area, season)
    cells = table.cells
    factors = cells[table.factors]
    lst = cells["lst"].to_numpy()
    fitted = model.fit(factors, lst, cells["x"].to_numpy(), cells["y"].to_numpy())
    importance = model.global_importance(factors, lst, fitted.shap)

    photo = cache.get_or_compute("wiki_photo", lambda: wiki.city_photo(city.wiki_title))
    stats = export.lst_stats(lst)
    entry = export.city_entry(city, photo, stats["lstMean"], fitted.r2_cv, bbox)
    document = export.city_document(
        entry=entry,
        period=export.period(table.period_label, table.lst_scenes, table.s2_scenes, table.lst_times),
        grid={"cellSizeM": int(CELL_SIZE_M), "halfSizeDeg": [round(v, 6) for v in half_size_deg(CELL_SIZE_M, city.center[1])],
              "count": len(cells)},
        features=export.feature_descriptions(table.factors, features.FACTORS),
        model={"type": "XGBoost", "r2Cv": export.r3(fitted.r2_cv), "maeCv": export.r3(fitted.mae_cv),
               "cv": f"spatial block {model.CV_FOLDS}-fold ({model.BLOCK_SIZE_M / 1000:g} km blocks)",
               "baseValue": export.r3(fitted.base_value)},
        stats=stats,
        importance=importance,
        cells=export.cells_block(cells["lon"], cells["lat"], lst,
                                 {key: cells[key] for key in table.factors},
                                 {key: fitted.shap[key] for key in table.factors}),
        districts=_districts(city, grid, cells, fitted.shap, cache),
    )
    population.enrich(document, CACHE_ROOT)
    weather.enrich(document, CACHE_ROOT)  # adds city.weather, so the cities.json entry gets it too
    if "overpass" not in document["city"].get("weather", {}):
        log.warning("%s: no weather at the Landsat overpass, skipping the energy balance", city.id)
    elif missing := energy.missing_factors(document):
        log.warning("%s: no %s, skipping the energy balance", city.id, ", ".join(missing))
    else:
        try:
            energy.enrich(document)
        except ValueError:  # e.g. no hot surface above the cold one to anchor the balance: the map stands without it
            log.exception("%s: energy balance failed, written without it", city.id)
    suffix = "" if season == "summer" else f"-{season}"
    export.write_json(out_dir / f"{city.id}{suffix}.json", document)
    browser_model.write(out_dir / f"model-{city.id}{suffix}.json", browser_model.document(fitted.booster, factors))
    if season == "summer":
        export.update_cities_index(out_dir / "cities.json", entry, list(CITIES))
    _log_summary(city, table, fitted, importance, stats, document)
    return document


def _districts(city: City, grid: Grid, cells, shap, cache: Cache) -> list:
    if city.osm_relation_id is None:
        return []
    elements = cache.get_or_compute(
        "osm_districts", lambda: osm.fetch_districts(city.osm_relation_id, city.district_admin_level, grid.bbox_lonlat()))
    if not elements:
        log.warning("%s: district boundaries unavailable, skipping", city.id)
        return []
    lon, lat = cells["lon"].to_numpy(), cells["lat"].to_numpy()
    districts = []
    for name, polygon in osm.district_polygons(elements, city.osm_relation_id):
        inside = shapely.contains_xy(polygon, lon, lat)
        if inside.any():
            districts.append(export.district_entry(
                name, polygon, cells["lst"].to_numpy()[inside],
                {key: shap[key].to_numpy()[inside] for key in shap.columns}))
    return districts


def _log_summary(city, table, fitted, importance, stats, document) -> None:
    log.info("%s: %d cells, Landsat %d scenes (%s), S2 %d scenes", city.id, len(table.cells),
             table.lst_scenes, table.period_label, table.s2_scenes)
    log.info("%s: r2Cv=%.3f maeCv=%.3f °C base=%.2f °C, LST %.1f..%.1f °C", city.id, fitted.r2_cv,
             fitted.mae_cv, fitted.base_value, stats["lstMin"], stats["lstMax"])
    for row in importance[:5]:
        log.info("  %-11s |SHAP|=%.3f °C  r=%+.2f", row["key"], row["meanAbsShap"], row["correlation"])
    if table.dropped:
        log.warning("%s: dropped factors %s", city.id, table.dropped)
    log.info("%s: %d districts", city.id, len(document.get("districts", [])))


def _log_population(document: dict) -> None:
    city_id = document["city"]["id"]
    if "population" in document:
        log.info("%s: %d people in %d cells", city_id, document["population"]["total"], len(document["cells"]["pop"]))
    kinds = [f["type"] for f in document.get("facilities", [])]
    log.info("%s: facilities %s", city_id, {kind: kinds.count(kind) for kind in sorted(set(kinds))})


def _log_weather(document: dict) -> None:
    city = document["city"]
    if "weather" not in city:
        return
    log.info("%s: summer %s", city["id"], city["weather"]["summer"])
    if "overpass" in city["weather"]:
        log.info("%s: at Landsat overpasses %s", city["id"], city["weather"]["overpass"])


def _log_energy(document: dict) -> None:
    info = document["energy"]
    log.info("%s: energy at %02d:00, S↓ %d W/m², L↓ %d W/m², anchors %.1f / %.1f °C, means %s",
             document["city"]["id"], info["localHour"], info["solarWm2"], info["longwaveDownWm2"],
             info["hotAnchorC"], info["coldAnchorC"], info["mean"])


def _refit_model(city_id: str, out_dir: Path) -> None:
    city_path = out_dir / f"{city_id}.json"
    city, document, gap_max, gap_mean = browser_model.refit_city(json.loads(city_path.read_text(encoding="utf-8")))
    export.write_json(city_path, city)
    path = out_dir / f"model-{city_id}.json"
    browser_model.write(path, document)
    log.info("%s: %s, %d trees, %.0f KB; SHAP rewritten from the same booster; refit vs old prediction: "
             "max %.3f °C, mean %.3f °C", city_id, path.name, len(document["trees"]), path.stat().st_size / 1024,
             gap_max, gap_mean)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--city", choices=list(CITIES))
    target.add_argument("--all", action="store_true")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--season", choices=["summer", "winter"], default="summer")
    parser.add_argument("--only", choices=["population", "weather", "energy", "model"],
                        help="run one light step over the existing <id>.json instead of the whole pipeline")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

    city_ids = list(CITIES) if args.all else [args.city]
    failed = []
    for city_id in city_ids:
        try:
            if args.only == "population":
                _log_population(population.enrich_file(args.out / f"{city_id}.json", CACHE_ROOT))
            elif args.only == "weather":
                _log_weather(weather.enrich_file(args.out / f"{city_id}.json", CACHE_ROOT))
            elif args.only == "energy":
                _log_energy(energy.enrich_file(args.out / f"{city_id}.json"))
            elif args.only == "model":
                _refit_model(city_id, args.out)
            else:
                process_city(get_city(city_id), args.out, args.season)
        except Exception:
            log.exception("%s failed", city_id)
            failed.append(city_id)
    if failed:
        raise SystemExit(f"Failed: {', '.join(failed)}")


if __name__ == "__main__":
    main()
