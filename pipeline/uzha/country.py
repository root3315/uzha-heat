"""The whole of Uzbekistan from MODIS 1 km: the cities' surface heat islands and the country's summer LST picture.

Pure parts only (no downloads): the list of cities, how the urban pixels and the rural reference ring of a city are
chosen on the MODIS grid, the heat island with its pixel counts, and the class breaks and colouring of the images.
"""
import io
from dataclasses import dataclass

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

URBAN_BUILT_MIN = 0.3  # WorldCover built-up share of a 1 km pixel for it to count as urban
RING_BUILT_MAX = 0.05  # ... below which a pixel is rural
RING_WATER_MAX = 0.05  # open-water share above which a pixel is left out of the ring
RING_INNER_M, RING_OUTER_M = 2000.0, 10000.0  # ring: this far from the urban edge
ELEVATION_TOLERANCE_M = 100.0  # ring pixels within this of the urban median elevation (theory Eq. 47)
MIN_PIXELS = 5  # fewer valid pixels on either side: no heat island

PALETTE = ("#36697a", "#9cbcc0", "#d9ddd7", "#f1c27f", "#e8892b", "#b8461d", "#5a1a10")


@dataclass(frozen=True)
class CountryCity:
    id: str
    name: str
    name_en: str
    region: str
    region_en: str
    center: tuple  # (lon, lat)
    regional_centre: bool


_TASHKENT_REGION = ("Ташкентская область", "Tashkent Region")
_FERGANA_REGION = ("Ферганская область", "Fergana Region")
_KASHKADARYA_REGION = ("Кашкадарьинская область", "Kashkadarya Region")

# Centres: tashkent, samarkand and bukhara as in cities.py; the rest are the OSM place nodes found through Nominatim
# (December 2026), rounded to 4 decimals.
COUNTRY_CITIES = (
    CountryCity("tashkent", "Ташкент", "Tashkent", "г. Ташкент", "Tashkent City", (69.2797, 41.3111), True),
    CountryCity("nurafshon", "Нурафшон", "Nurafshon", *_TASHKENT_REGION, (69.3578, 41.0429), True),
    CountryCity("nukus", "Нукус", "Nukus", "Республика Каракалпакстан", "Republic of Karakalpakstan",
                (59.6177, 42.4600), True),
    CountryCity("urgench", "Ургенч", "Urgench", "Хорезмская область", "Khorezm Region", (60.6313, 41.5518), True),
    CountryCity("bukhara", "Бухара", "Bukhara", "Бухарская область", "Bukhara Region", (64.4286, 39.7747), True),
    CountryCity("navoiy", "Навои", "Navoiy", "Навоийская область", "Navoiy Region", (65.3734, 40.1035), True),
    CountryCity("samarkand", "Самарканд", "Samarkand", "Самаркандская область", "Samarkand Region",
                (66.9750, 39.6542), True),
    CountryCity("qarshi", "Карши", "Qarshi", *_KASHKADARYA_REGION, (65.8005, 38.8406), True),
    CountryCity("termez", "Термез", "Termez", "Сурхандарьинская область", "Surxondaryo Region", (67.2832, 37.2442),
                True),
    CountryCity("jizzakh", "Джизак", "Jizzakh", "Джизакская область", "Jizzakh Region", (67.8234, 40.1332), True),
    CountryCity("guliston", "Гулистан", "Guliston", "Сырдарьинская область", "Sirdaryo Region", (68.7759, 40.4960),
                True),
    CountryCity("namangan", "Наманган", "Namangan", "Наманганская область", "Namangan Region", (71.6726, 40.9996),
                True),
    CountryCity("andijan", "Андижан", "Andijan", "Андижанская область", "Andijan Region", (72.3507, 40.7833), True),
    CountryCity("fergana", "Фергана", "Fergana", *_FERGANA_REGION, (71.7913, 40.3765), True),
    CountryCity("kokand", "Коканд", "Kokand", *_FERGANA_REGION, (70.9401, 40.5332), False),
    CountryCity("margilan", "Маргилан", "Margilan", *_FERGANA_REGION, (71.7195, 40.4695), False),
    CountryCity("chirchiq", "Чирчик", "Chirchiq", *_TASHKENT_REGION, (69.5812, 41.4726), False),
    CountryCity("angren", "Ангрен", "Angren", *_TASHKENT_REGION, (70.0979, 41.0183), False),
    CountryCity("olmaliq", "Алмалык", "Olmaliq", *_TASHKENT_REGION, (69.6072, 40.8457), False),
    CountryCity("shahrisabz", "Шахрисабз", "Shahrisabz", *_KASHKADARYA_REGION, (66.8279, 39.0526), False),
)


def block_share(classes: np.ndarray, factor: int, code: int, no_data: int = 0) -> np.ndarray:
    """Share of `code` among the known pixels of each `factor` x `factor` block; NaN where most are unknown."""
    rows, cols = classes.shape[0] // factor, classes.shape[1] // factor
    blocks = classes[: rows * factor, : cols * factor].reshape(rows, factor, cols, factor)
    known = (blocks != no_data).sum(axis=(1, 3))
    hits = (blocks == code).sum(axis=(1, 3))
    with np.errstate(invalid="ignore", divide="ignore"):
        share = hits / known
    return np.where(known >= factor * factor / 2, share, np.nan)


def select_urban(built: np.ndarray, inside: np.ndarray, threshold: float = URBAN_BUILT_MIN) -> np.ndarray:
    """The city's urban pixels: centre inside the city's administrative outline and built-up share >= threshold.

    The outline keeps the dense villages around a city (Fergana valley, Khorezm) from being counted as the city,
    which a connected patch of built-up pixels would chain into.
    """
    return inside & (np.nan_to_num(built, nan=0.0) >= threshold)


def edge_distance(x: np.ndarray, y: np.ndarray, urban: np.ndarray, pixel: float) -> np.ndarray:
    """Distance (m) of every pixel from the urban edge: to the nearest urban pixel centre less half a pixel.

    `x`, `y` are the pixel centres in metres (a local metric projection); infinite when there is no urban pixel.
    """
    if not urban.any():
        return np.full(urban.shape, np.inf)
    tree = cKDTree(np.column_stack([x[urban], y[urban]]))
    distance, _ = tree.query(np.column_stack([x.ravel(), y.ravel()]))
    return np.maximum(distance.reshape(urban.shape) - pixel / 2, 0.0)


def select_ring(built: np.ndarray, water: np.ndarray, elevation: np.ndarray, urban: np.ndarray,
                distance: np.ndarray) -> np.ndarray:
    """Rural reference pixels: built share < RING_BUILT_MAX, water share <= RING_WATER_MAX, RING_INNER_M to
    RING_OUTER_M from the urban edge, elevation within ELEVATION_TOLERANCE_M of the urban median."""
    urban_elevation = elevation[urban & np.isfinite(elevation)]
    if urban_elevation.size == 0:
        return np.zeros(urban.shape, bool)
    reference = float(np.median(urban_elevation))
    with np.errstate(invalid="ignore"):
        return (~urban & (built < RING_BUILT_MAX) & (water <= RING_WATER_MAX)
                & (distance >= RING_INNER_M) & (distance <= RING_OUTER_M)
                & (np.abs(elevation - reference) <= ELEVATION_TOLERANCE_M))


def heat_island(lst: np.ndarray, urban: np.ndarray, ring: np.ndarray, min_pixels: int = MIN_PIXELS) -> tuple:
    """(value, reason): value = {suhi, urban, ring, urbanPixels, ringPixels} from the medians of the pixels with
    valid LST, or None with the reason when a side has fewer than `min_pixels` of them."""
    valid = np.isfinite(lst)
    inside, outside = lst[urban & valid], lst[ring & valid]
    short = [f"{len(values)} {side} pixels with valid LST (need {min_pixels})"
             for side, values in (("urban", inside), ("ring", outside)) if len(values) < min_pixels]
    if short:
        return None, " and ".join(short)
    urban_median, ring_median = float(np.median(inside)), float(np.median(outside))
    return {"suhi": round(urban_median - ring_median, 2), "urban": round(urban_median, 1),
            "ring": round(ring_median, 1), "urbanPixels": int(len(inside)), "ringPixels": int(len(outside))}, None


def class_breaks(values: np.ndarray, classes: int = len(PALETTE), step: float = 0.5) -> list:
    """Equal-count class breaks (classes - 1 of them) of the finite values, rounded to `step` and kept increasing."""
    finite = values[np.isfinite(values)]
    if finite.size == 0:
        raise ValueError("no finite value to break into classes")
    raw = np.quantile(finite, np.arange(1, classes) / classes)
    breaks = []
    for value in raw:
        rounded = round(float(value) / step) * step
        breaks.append(max(rounded, breaks[-1] + step) if breaks else rounded)
    return breaks


def classify(values: np.ndarray, breaks: list) -> np.ndarray:
    """Palette index per pixel (0 coldest) and len(breaks) + 1 for no data."""
    index = np.digitize(values, breaks).astype(np.uint8)
    index[~np.isfinite(values)] = len(breaks) + 1
    return index


def palette_png(index: np.ndarray, palette: tuple = PALETTE) -> bytes:
    """An indexed PNG: palette colours, the index after the last colour fully transparent."""
    rgb = [int(colour[i:i + 2], 16) for colour in palette for i in (1, 3, 5)] + [0, 0, 0]
    image = Image.fromarray(index, mode="P")
    image.putpalette(rgb)
    alpha = bytes([255] * len(palette) + [0])
    out = io.BytesIO()
    image.save(out, format="PNG", optimize=True, transparency=alpha)
    return out.getvalue()
