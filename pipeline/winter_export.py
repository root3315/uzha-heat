"""Build a winter Tashkent-style city document from cached winter rasters.

This helper uses the existing published city factors and population/facility
metadata, replacing temperature and winter Sentinel-2 NDVI/albedo with winter rasters.
Completed rasters are cached for repeatable reruns.
"""
import argparse
import json
import pickle
from pathlib import Path

import numpy as np
import pandas as pd
from pyproj import Transformer

from .uzha import browser_model, export, model
from .uzha.boundary import city_extent
from .uzha.cache import Cache
from .uzha.cities import CITIES, City, get_city
from .uzha.grid import Grid, aggregate, half_size_deg
from .uzha.sources import landsat, sentinel

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "web" / "public" / "data"


def process_city(city: City) -> None:
    with (DATA / f"{city.id}.json").open(encoding="utf-8") as source:
        published = json.load(source)

    bbox, _ = city_extent(city)
    grid = Grid.from_bbox(bbox, 200.0)
    cache_root = ROOT / "pipeline" / "cache" / f"{city.id}_{grid.key()}"
    cache = Cache(cache_root)
    fine = grid.raster(7)
    winter_lst = cache.get_or_compute("landsat-winter", lambda: landsat.winter_lst(bbox, fine))
    winter_surface = cache.get_or_compute("sentinel2-winter", lambda: sentinel.winter_surface(bbox, fine))

    lst_200, _ = aggregate(winter_lst.lst, 7)
    ndvi_200, _ = aggregate(winter_surface.ndvi, 7)
    albedo_200, _ = aggregate(winter_surface.albedo, 7)

    lon = pd.Series(published["cells"]["lon"])
    lat = pd.Series(published["cells"]["lat"])
    to_utm = Transformer.from_crs("EPSG:4326", grid.crs, always_xy=True)
    x, y = to_utm.transform(lon.to_numpy(), lat.to_numpy())
    row, col, inside = grid.cell_index(x, y)

    lst = lst_200[row, col]
    ndvi = ndvi_200[row, col]
    albedo = albedo_200[row, col]
    keep = inside & np.isfinite(lst) & np.isfinite(ndvi) & np.isfinite(albedo)

    values = {key: np.asarray(column)[keep] for key, column in published["cells"]["values"].items()}
    values["ndvi"] = ndvi[keep]
    values["albedo"] = albedo[keep]
    lst = lst[keep]
    lon = lon.to_numpy()[keep]
    lat = lat.to_numpy()[keep]

    keys = [meta["key"] for meta in published["features"] if meta["key"] in values]
    frame = pd.DataFrame({key: values[key] for key in keys})
    to_fit = Transformer.from_crs("EPSG:4326", grid.crs, always_xy=True)
    fit_x, fit_y = to_fit.transform(lon, lat)
    fitted = model.fit(frame, lst, fit_x, fit_y)
    importance = model.global_importance(frame, lst, fitted.shap)

    entry = export.city_entry(city, published["city"].get("photo"), fitted.prediction.mean(), fitted.r2_cv, bbox)
    period = export.period(winter_lst.period.label, winter_lst.scenes, winter_surface.scenes,
                          tuple(getattr(winter_lst, "times", ())))
    document = export.city_document(
        entry=entry,
        period=period,
        grid={"cellSizeM": 200, "halfSizeDeg": [round(v, 6) for v in half_size_deg(200.0, city.center[1])], "count": len(lst)},
        features=[meta for meta in published["features"] if meta["key"] in keys],
        model={"type": "XGBoost", "r2Cv": export.r3(fitted.r2_cv), "maeCv": export.r3(fitted.mae_cv),
               "cv": "spatial block 5-fold (2 km blocks)", "baseValue": export.r3(fitted.base_value)},
        stats=export.lst_stats(lst),
        importance=importance,
        cells=export.cells_block(lon, lat, lst, {key: values[key] for key in keys},
                                 {key: fitted.shap[key].to_numpy() for key in keys}),
        districts=published.get("districts", []),
    )

    if published.get("population") is not None:
        document["population"] = published["population"]
    if published.get("facilities"):
        document["facilities"] = published["facilities"]

    export.write_json(DATA / f"{city.id}-winter.json", document)
    browser_model.write(DATA / f"model-{city.id}-winter.json", browser_model.document(fitted.booster, frame))
    print(f"{city.id}: {len(lst)} winter cells, {winter_lst.scenes} Landsat scenes, {winter_surface.scenes} Sentinel-2 scenes")
    print(f"LST {lst.min():.1f}..{lst.max():.1f} C; R2 {fitted.r2_cv:.3f}; MAE {fitted.mae_cv:.3f} C")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city", action="append", help="published city id; repeat for several")
    parser.add_argument("--all", action="store_true")
    args = parser.parse_args()
    if args.all:
        city_ids = list(CITIES)
    elif args.city:
        city_ids = args.city
    else:
        city_ids = ["tashkent"]
    for city_id in city_ids:
        process_city(get_city(city_id))


if __name__ == "__main__":
    main()
