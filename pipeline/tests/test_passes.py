from datetime import date, datetime, timezone
from types import SimpleNamespace

import numpy as np

from pipeline.uzha.passes import (PassCells, candidates_by_month, cell_index, compare, hottest, passes_document,
                                  search_range, values_at)


def scene(when: str, cloud: float, footprint=(0, 0, 10, 10)):
    west, south, east, north = footprint
    polygon = {"type": "Polygon", "coordinates": [[[west, south], [east, south], [east, north], [west, north], [west, south]]]}
    return SimpleNamespace(datetime=datetime.fromisoformat(when).replace(tzinfo=timezone.utc),
                           properties={"eo:cloud_cover": cloud}, geometry=polygon)


def test_search_range_reaches_back_twelve_months_from_the_first_of_the_month():
    assert search_range(date(2026, 12, 4)) == "2026-01-01/2026-12-04"
    assert search_range(date(2026, 3, 15)) == "2025-04-01/2026-03-15"


def test_candidates_skip_scenes_that_only_graze_the_city_and_sort_by_cloud():
    city = (1, 1, 5, 5)
    clear_edge = scene("2026-11-03T06:00:00", 1, footprint=(4, 0, 10, 10))
    cloudy = scene("2026-11-19T06:00:00", 30)
    clearer = scene("2026-11-11T06:00:00", 5)
    october = scene("2026-10-26T06:00:00", 10)
    months = candidates_by_month([clear_edge, cloudy, clearer, october], city)
    assert list(months) == ["2026-11", "2026-10"]
    assert months["2026-11"] == [clearer, cloudy]


def test_values_at_takes_seen_cells_and_leaves_the_rest_unknown():
    mean = np.array([[30.0, 31.0], [32.0, 33.0]])
    valid = np.array([[1.0, 0.2], [1.0, 1.0]])
    index = cell_index(np.array([0, 0, 1, 5]), np.array([0, 1, 1, 0]), mean.shape)
    out = values_at(mean, valid, index)
    assert out[0] == 30.0 and np.isnan(out[1]) and out[2] == 33.0 and np.isnan(out[3])


def test_compare_finds_the_same_pattern_one_season_colder():
    summer = np.linspace(40, 50, 100)
    winter = summer - 30
    result = compare(summer, winter)
    assert result["r"] == 1.0 and result["hotKept"] == 100 and result["cellsSeen"] == 100


def test_hottest_is_the_top_tenth_of_the_finite_cells():
    values = np.array([np.nan, *range(20)], dtype=float)
    assert hottest(values).sum() == 2


def test_document_lists_the_newest_pass_first_with_nulls_for_unseen_cells():
    summer = np.array([40.0, 45.0, 50.0])
    old = PassCells("2026-01-03T06:00:00Z", "landsat-8", 14, np.array([1.0, 2.0, np.nan]))
    new = PassCells("2026-11-03T06:00:00Z", "landsat-9", 17, np.array([18.0, 19.5, 21.0]))
    document = passes_document([old, new], summer, "июнь–август 2023–2025", 3)
    assert [p["time"] for p in document["passes"]] == [new.when, old.when]
    assert document["passes"][1]["values"] == [1.0, 2.0, None]
