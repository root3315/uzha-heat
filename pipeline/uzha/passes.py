"""Recent Landsat passes over a city, one per month, on the city's own 200 m cells, set against the summer map.

The summer map is a median of many clear passes; a single pass is one morning. Each pass is kept as it was measured
(°C per cell) with three numbers that say how it relates to the summer map: its city mean, the Pearson r of its cells
with the summer cells, and how many of the summer's hottest cells are among its own hottest.
"""
import math
from dataclasses import dataclass
from datetime import date

import numpy as np
from shapely.geometry import box, shape

FORMAT = "uzha-passes-1"
MONTHS = 12
MAX_SCENE_CLOUD = 50
TRIES_PER_MONTH = 4
# A scene is tried only if its footprint covers this share of the city's box: path edges see a sliver of the city.
MIN_FOOTPRINT_COVER = 0.9
# A pass is kept when it saw at least this share of the city's cells, and a cell when it saw this share of its pixels.
MIN_CELL_SHARE = 0.6
MIN_PIXEL_SHARE = 0.5
HOT_SHARE = 0.1


@dataclass(frozen=True)
class PassCells:
    """One pass on the city's cells: °C per cell, NaN where the pass did not see it."""

    when: str  # ISO UTC time of the scene
    platform: str
    cloud_pct: float
    values: np.ndarray


def month_key(iso: str) -> str:
    return iso[:7]


def search_range(today: date, months: int = MONTHS) -> str:
    """The STAC datetime range from the first day of the month `months` - 1 months back to today."""
    year, month = today.year, today.month - (months - 1)
    while month < 1:
        month += 12
        year -= 1
    return f"{year}-{month:02d}-01/{today.isoformat()}"


def footprint_cover(item, bbox: tuple) -> float:
    """Share of the city's lon/lat box inside the scene's footprint."""
    city = box(*bbox)
    return shape(item.geometry).intersection(city).area / city.area


def candidates_by_month(items: list, bbox: tuple) -> dict:
    """Scenes that cover the city, grouped by month, the clearest first, at most TRIES_PER_MONTH each; newest first."""
    months = {}
    covering = [item for item in items if footprint_cover(item, bbox) >= MIN_FOOTPRINT_COVER]
    for item in sorted(covering, key=lambda i: i.properties["eo:cloud_cover"]):
        group = months.setdefault(month_key(item.datetime.isoformat()), [])
        if len(group) < TRIES_PER_MONTH:
            group.append(item)
    return dict(sorted(months.items(), reverse=True))


def cell_index(rows: np.ndarray, cols: np.ndarray, shape: tuple) -> np.ndarray:
    """Flat indices of the cells into a (rows, cols) grid; -1 for a cell outside it."""
    inside = (rows >= 0) & (rows < shape[0]) & (cols >= 0) & (cols < shape[1])
    return np.where(inside, rows * shape[1] + cols, -1)


def values_at(mean: np.ndarray, valid: np.ndarray, index: np.ndarray) -> np.ndarray:
    """The aggregated grid at the city's cells, NaN where too few pixels were seen or the cell is off the grid."""
    flat_mean, flat_valid = mean.ravel(), valid.ravel()
    safe = np.clip(index, 0, None)
    seen = (index >= 0) & (flat_valid[safe] >= MIN_PIXEL_SHARE)
    return np.where(seen, flat_mean[safe], np.nan)


def seen_share(values: np.ndarray) -> float:
    return float(np.isfinite(values).mean()) if values.size else 0.0


def hottest(values: np.ndarray, share: float = HOT_SHARE) -> np.ndarray:
    """Mask of the cells in the top `share` of the finite values."""
    finite = np.isfinite(values)
    if not finite.any():
        return finite
    threshold = np.quantile(values[finite], 1 - share)
    return finite & (values >= threshold)


def compare(summer: np.ndarray, values: np.ndarray) -> dict:
    """The pass against the summer map, over the cells both saw."""
    both = np.isfinite(summer) & np.isfinite(values)
    r = float(np.corrcoef(summer[both], values[both])[0, 1]) if both.sum() > 2 else math.nan
    summer_hot = hottest(np.where(both, summer, np.nan))
    pass_hot = hottest(np.where(both, values, np.nan))
    kept = float((summer_hot & pass_hot).sum() / summer_hot.sum() * 100) if summer_hot.any() else math.nan
    seen = values[np.isfinite(values)]
    return {
        "mean": _round(float(seen.mean())) if seen.size else None,
        "r": _round(r, 2),
        "hotKept": _round(kept, 0),
        "cellsSeen": _round(seen_share(values) * 100, 0),
    }


def pass_entry(cells: PassCells, summer: np.ndarray) -> dict:
    return {
        "time": cells.when,
        "platform": cells.platform,
        "cloudPct": _round(cells.cloud_pct, 0),
        **compare(summer, cells.values),
        "values": [_round(v) for v in cells.values.tolist()],
    }


def passes_document(passes: list, summer: np.ndarray, period_label: str, cell_count: int) -> dict:
    """The web file: newest pass first; `values` in the order of the city file's cells."""
    return {
        "format": FORMAT,
        "product": "Landsat 8/9 Collection 2 Level-2, ST_B10",
        "summerPeriod": period_label,
        "cells": cell_count,
        "hotShare": HOT_SHARE,
        "passes": [pass_entry(p, summer) for p in sorted(passes, key=lambda p: p.when, reverse=True)],
    }


def _round(value: float, digits: int = 1):
    return None if value is None or not math.isfinite(value) else round(float(value), digits) if digits else int(round(value))
