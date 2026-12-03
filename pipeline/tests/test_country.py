import io

import numpy as np
import pytest
from PIL import Image

from pipeline.uzha.country import (COUNTRY_CITIES, MIN_PIXELS, PALETTE, RING_INNER_M, RING_OUTER_M, block_share,
                                   class_breaks, classify, edge_distance, heat_island, palette_png, select_ring,
                                   select_urban)

PIXEL = 1000.0


def _grid(size: int = 31):
    """Pixel centres in metres on a square grid with the origin at the middle pixel."""
    coords = (np.arange(size) - size // 2) * PIXEL
    x, y = np.meshgrid(coords, -coords)
    return x, y


def test_block_share_counts_known_pixels_only():
    classes = np.array([[50, 50, 10, 10],
                        [50, 0, 10, 80],
                        [0, 0, 0, 0],
                        [0, 0, 0, 50]], dtype=np.uint8)
    built = block_share(classes, 2, 50)
    assert built[0, 0] == pytest.approx(1.0)  # 3 of 3 known
    assert built[0, 1] == pytest.approx(0.0)
    assert np.isnan(built[1, 0]) and np.isnan(built[1, 1])  # fewer than half the pixels known
    assert block_share(classes, 2, 80)[0, 1] == pytest.approx(0.25)


def test_select_urban_is_built_up_inside_the_outline():
    built = np.array([[0.6, 0.29, np.nan],
                      [0.3, 0.9, 0.0],
                      [0.8, 0.5, 0.4]])
    inside = np.array([[True, True, True],
                       [True, True, True],
                       [False, False, True]])
    assert select_urban(built, inside).tolist() == [[True, False, False],
                                                    [True, True, False],
                                                    [False, False, True]]
    assert not select_urban(built, np.zeros(built.shape, bool)).any()


def test_ring_is_rural_dry_at_the_city_height_and_at_the_right_distance():
    x, y = _grid()
    urban = np.zeros(x.shape, bool)
    urban[14:17, 14:17] = True
    built = np.where(urban, 0.6, 0.0)
    water = np.zeros(x.shape)
    height = np.full(x.shape, 400.0)
    built[15, 20] = 0.2  # a village 5 km east
    water[20, 15] = 0.5  # a lake 5 km south
    height[15, 9] = 520.0  # a hill 6 km west
    distance = edge_distance(x, y, urban, PIXEL)
    ring = select_ring(built, water, height, urban, distance)
    assert distance[15, 17] == pytest.approx(PIXEL / 2)
    assert not ring[urban].any()
    assert not ring[15, 18]  # 1.5 km from the edge: too close
    assert ring[15, 19]  # 2.5 km
    assert not ring[15, 20] and not ring[20, 15] and not ring[15, 9]
    assert ring[15, 26]  # 9.5 km
    assert np.all((distance[ring] >= RING_INNER_M) & (distance[ring] <= RING_OUTER_M))


def test_edge_distance_without_urban_pixels_is_infinite():
    x, y = _grid(5)
    assert np.isinf(edge_distance(x, y, np.zeros(x.shape, bool), PIXEL)).all()


def test_heat_island_is_median_urban_minus_median_ring():
    lst = np.array([30.0, 31.0, 32.0, 33.0, 34.0, 25.0, 26.0, 27.0, 28.0, 29.0, 100.0, np.nan])
    urban = np.array([True] * 5 + [False] * 7)
    ring = np.array([False] * 5 + [True] * 5 + [False, True])
    value, reason = heat_island(lst, urban, ring)
    assert reason is None
    assert value == {"suhi": 5.0, "urban": 32.0, "ring": 27.0, "urbanPixels": 5, "ringPixels": 5}


def test_heat_island_needs_enough_valid_pixels_on_each_side():
    lst = np.array([30.0, 31.0, np.nan, 33.0, 34.0] + [25.0] * 3)
    urban = np.array([True] * 5 + [False] * 3)
    ring = ~urban
    value, reason = heat_island(lst, urban, ring)
    assert value is None
    assert f"4 urban pixels with valid LST (need {MIN_PIXELS})" in reason and "3 ring pixels" in reason
    value, reason = heat_island(lst, urban, ring, min_pixels=3)
    assert reason is None and value["urbanPixels"] == 4 and value["ringPixels"] == 3


def test_class_breaks_are_six_increasing_steps():
    values = np.concatenate([np.linspace(20, 50, 1000), [np.nan]])
    breaks = class_breaks(values)
    assert len(breaks) == len(PALETTE) - 1
    assert all(b > a for a, b in zip(breaks, breaks[1:]))
    assert all(b * 2 == round(b * 2) for b in breaks)
    assert class_breaks(np.full(100, 30.0)) == [30.0, 30.5, 31.0, 31.5, 32.0, 32.5]


def test_classify_and_png_keep_no_data_transparent():
    breaks = [10, 20, 30, 40, 50, 60]
    values = np.array([[5.0, 15.0, 65.0, np.nan]])
    index = classify(values, breaks)
    assert index.tolist() == [[0, 1, 6, 7]]
    image = Image.open(io.BytesIO(palette_png(index))).convert("RGBA")
    pixels = [image.getpixel((i, 0)) for i in range(4)]
    assert pixels[0] == (0x36, 0x69, 0x7a, 255) and pixels[2] == (0x5a, 0x1a, 0x10, 255)
    assert pixels[3][3] == 0


def test_city_list_is_unique_and_has_the_fourteen_centres():
    ids = [city.id for city in COUNTRY_CITIES]
    assert len(ids) == len(set(ids))
    assert sum(city.regional_centre for city in COUNTRY_CITIES) == 14
    assert {"tashkent", "samarkand", "bukhara"} <= set(ids)
    for city in COUNTRY_CITIES:
        lon, lat = city.center
        assert 56 < lon < 73.2 and 37 < lat < 45.6


def test_every_city_has_an_outline():
    from pipeline.uzha import boundary
    assert all(boundary.load(city.id) is not None for city in COUNTRY_CITIES)
