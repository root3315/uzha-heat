"""Export the recent Landsat passes of each city, one per month, for the site's Passes layer.

For each of the last 12 months the clearest Landsat 8/9 scene over the city is read on the same 200 m cells as the
city file, and kept if it saw most of the city. Scene reads are cached per scene, so a rerun only reads new passes.
Writes web/public/data/passes-<city>.json and marks the file in cities.json.

Usage (from the project root):
    python -m pipeline.passes --all
    python -m pipeline.passes --city tashkent
"""
import argparse
import json
import logging
from datetime import date
from pathlib import Path

import numpy as np
from pyproj import Transformer

from .uzha import boundary
from .uzha.cache import Cache
from .uzha.cities import CITIES, City, get_city
from .uzha.export import mark_city_file
from .uzha.features import FINE_FACTOR
from .uzha.grid import WGS84, Grid, aggregate
from .uzha.passes import (MAX_SCENE_CLOUD, MIN_CELL_SHARE, PassCells, candidates_by_month, cell_index,
                          passes_document, search_range, seen_share, values_at)
from .uzha.sources.landsat import _scene_lst
from .uzha.stac import search

PIPELINE_DIR = Path(__file__).resolve().parent
DATA_DIR = PIPELINE_DIR.parent / "web" / "public" / "data"
CACHE_ROOT = PIPELINE_DIR / "cache"
CELL_SIZE_M = 200.0

log = logging.getLogger("uzha")


def city_cells(grid: Grid, document: dict) -> np.ndarray:
    """Flat grid indices of the city file's cells, from their centres."""
    cells = document["cells"]
    to_grid = Transformer.from_crs(WGS84, grid.crs, always_xy=True)
    x, y = to_grid.transform(np.asarray(cells["lon"]), np.asarray(cells["lat"]))
    cols = np.floor((x - grid.left) / grid.cell_size).astype(int)
    rows = np.floor((grid.top - y) / grid.cell_size).astype(int)
    return cell_index(rows, cols, grid.shape)


def read_pass(item, grid: Grid, index: np.ndarray, cache: Cache) -> PassCells:
    def compute():
        mean, valid = aggregate(_scene_lst(item, grid.raster(FINE_FACTOR)), FINE_FACTOR)
        return values_at(mean, valid, index)

    values = cache.get_or_compute(f"pass_{item.id}", compute)
    return PassCells(item.datetime.isoformat().replace("+00:00", "Z"), item.properties.get("platform", ""),
                     float(item.properties["eo:cloud_cover"]), values)


def monthly_passes(city: City, grid: Grid, index: np.ndarray, cache: Cache, today: date) -> list:
    query = {"platform": {"in": ["landsat-8", "landsat-9"]}, "eo:cloud_cover": {"lt": MAX_SCENE_CLOUD}}
    bbox = grid.bbox_lonlat()
    items = search("landsat-c2-l2", bbox, search_range(today), query)
    kept = []
    for month, candidates in candidates_by_month(items, bbox).items():
        for item in candidates:
            cells = read_pass(item, grid, index, cache)
            share = seen_share(cells.values)
            log.info("%s %s: %s, cloud %.0f%%, cells seen %.0f%%", city.id, month, item.id, cells.cloud_pct, share * 100)
            if share >= MIN_CELL_SHARE:
                kept.append(cells)
                break
    return kept


def export_city(city: City, today: date, directory: Path = DATA_DIR) -> Path | None:
    source = directory / f"{city.id}.json"
    if not source.exists():
        log.warning("%s: no city file, skipped", city.id)
        return None
    document = json.loads(source.read_text(encoding="utf-8"))
    bbox, _ = boundary.city_extent(city)
    grid = Grid.from_bbox(bbox, CELL_SIZE_M)
    cache = Cache(CACHE_ROOT / f"{city.id}_{grid.key()}")
    index = city_cells(grid, document)
    summer = np.asarray(document["cells"]["lst"], dtype=float)
    passes = monthly_passes(city, grid, index, cache, today)
    path = directory / f"passes-{city.id}.json"
    output = passes_document(passes, summer, document["period"]["label"], len(summer))
    path.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    mark_city_file(directory / "cities.json", city.id, "passes")
    log.info("written %s: %d passes", path, len(passes))
    return path


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--city", choices=list(CITIES))
    target.add_argument("--all", action="store_true")
    parser.add_argument("--today", type=date.fromisoformat, default=date.today(), help="last day searched (YYYY-MM-DD)")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    for city_id in CITIES if args.all else [args.city]:
        try:
            export_city(get_city(city_id), args.today)
        except Exception:  # one city's outage should not lose the others
            log.exception("%s: passes failed", city_id)


if __name__ == "__main__":
    main()
