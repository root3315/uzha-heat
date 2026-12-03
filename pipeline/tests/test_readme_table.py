import json

import pytest

from pipeline.readme_table import END, START, city_rows, country_count, markdown, replace_block, write_readme


def _write(directory, name, document):
    (directory / name).write_text(json.dumps(document, ensure_ascii=False), encoding="utf-8")


@pytest.fixture
def data(tmp_path):
    _write(tmp_path, "cities.json", [{"id": "tashkent", "name": "Ташкент", "nameEn": "Tashkent"},
                                     {"id": "bukhara", "name": "Бухара", "nameEn": "Bukhara"}])
    _write(tmp_path, "tashkent.json", {"model": {"r2Cv": 0.789, "maeCv": 1.267}, "period": {"lstScenes": 15}})
    _write(tmp_path, "bukhara.json", {"model": {"r2Cv": 0.694, "maeCv": 1.371}, "period": {"lstScenes": 30}})
    _write(tmp_path, "physics.json", {"tashkent": {"skill": {"physics": {"r2": 0.547, "mae": 1.879}}}})
    _write(tmp_path, "country.json", {"cities": [
        {"id": "tashkent", "day": {"suhi": 3.72}, "night": {"suhi": 3.86}},
        {"id": "bukhara", "day": {"suhi": -0.44}, "night": None},
        {"id": "nukus", "day": None, "night": None},
    ]})
    return tmp_path


def test_rows_follow_cities_json_and_leave_unpublished_figures_empty(data):
    rows = city_rows(data)
    assert [row["id"] for row in rows] == ["tashkent", "bukhara"]
    assert rows[0]["physics"] == (0.547, 1.879) and rows[1]["physics"] is None
    assert (rows[1]["day"], rows[1]["night"], rows[1]["scenes"]) == (-0.44, None, 30)
    assert country_count(data) == 3


def test_english_table(data):
    table = markdown(city_rows(data), country_count(data), "en")
    assert "| Tashkent | 0.79 | 1.3 | 0.55 / 1.9 | +3.7 / +3.9 | 15 |" in table
    assert "| Bukhara | 0.69 | 1.4 | — | −0.4 / — | 30 |" in table
    assert "holds 3 cities" in table


def test_russian_table_uses_decimal_commas(data):
    table = markdown(city_rows(data), country_count(data), "ru")
    assert "| Ташкент | 0,79 | 1,3 | 0,55 / 1,9 | +3,7 / +3,9 | 15 |" in table
    assert "3 городов" in table


def test_missing_files_give_dashes_not_errors(tmp_path):
    _write(tmp_path, "cities.json", [{"id": "andijan", "name": "Андижан", "nameEn": "Andijan"}])
    table = markdown(city_rows(tmp_path), country_count(tmp_path), "en")
    assert "| Andijan | — | — | — | — / — | — |" in table


def test_replace_block_swaps_only_what_is_between_the_markers():
    text = f"before\n{START}\nold\n{END}\nafter\n"
    assert replace_block(text, "new") == f"before\n{START}\nnew\n{END}\nafter\n"
    with pytest.raises(ValueError):
        replace_block("no markers", "new")


def test_write_readme_keeps_crlf_line_endings(tmp_path):
    path = tmp_path / "README.md"
    path.write_bytes(f"a\r\n{START}\r\nold\r\n{END}\r\nb\r\n".encode("utf-8"))
    write_readme(path, "x\ny")
    assert path.read_bytes() == f"a\r\n{START}\r\nx\r\ny\r\n{END}\r\nb\r\n".encode("utf-8")
