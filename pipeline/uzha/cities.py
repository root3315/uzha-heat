from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class City:
    id: str
    name: str
    name_en: str
    country: str
    center: tuple  # (lon, lat)
    bbox: tuple  # (west, south, east, north), degrees; fallback when boundaries/<id>.geojson is missing
    wiki_title: str
    osm_relation_id: Optional[int] = None
    district_admin_level: Optional[int] = None


CITIES = {
    "tashkent": City(
        id="tashkent",
        name="Ташкент",
        name_en="Tashkent",
        country="Узбекистан",
        center=(69.2797, 41.3111),
        bbox=(69.12, 41.16, 69.48, 41.43),
        wiki_title="Ташкент",
        osm_relation_id=2216724,
        district_admin_level=6,
    ),
    "samarkand": City(
        id="samarkand",
        name="Самарканд",
        name_en="Samarkand",
        country="Узбекистан",
        center=(66.9750, 39.6542),
        bbox=(66.86, 39.59, 67.07, 39.72),
        wiki_title="Самарканд",
    ),
    "bukhara": City(
        id="bukhara",
        name="Бухара",
        name_en="Bukhara",
        country="Узбекистан",
        center=(64.4286, 39.7747),
        bbox=(64.36, 39.70, 64.54, 39.86),
        wiki_title="Бухара",
    ),
    "namangan": City(
        id="namangan",
        name="Наманган",
        name_en="Namangan",
        country="Узбекистан",
        center=(71.6726, 40.9996),
        bbox=(71.52, 40.96, 71.75, 41.15),
        wiki_title="Наманган",
    ),
    "andijan": City(
        id="andijan",
        name="Андижан",
        name_en="Andijan",
        country="Узбекистан",
        center=(72.3507, 40.7833),
        bbox=(72.28, 40.70, 72.44, 40.83),
        wiki_title="Андижан",
    ),
    "fergana": City(
        id="fergana",
        name="Фергана",
        name_en="Fergana",
        country="Узбекистан",
        center=(71.7913, 40.3765),
        bbox=(71.70, 40.33, 71.88, 40.46),
        wiki_title="Фергана",
    ),
    "qarshi": City(
        id="qarshi",
        name="Карши",
        name_en="Qarshi",
        country="Узбекистан",
        center=(65.8005, 38.8406),
        bbox=(65.73, 38.79, 65.86, 38.90),
        wiki_title="Карши",
    ),
    "nukus": City(
        id="nukus",
        name="Нукус",
        name_en="Nukus",
        country="Узбекистан",
        center=(59.6177, 42.4600),
        bbox=(59.54, 42.35, 59.68, 42.56),
        wiki_title="Нукус",
    ),
    "urgench": City(
        id="urgench",
        name="Ургенч",
        name_en="Urgench",
        country="Узбекистан",
        center=(60.6313, 41.5518),
        bbox=(60.58, 41.52, 60.68, 41.59),
        wiki_title="Ургенч",
    ),
    "termez": City(
        id="termez",
        name="Термез",
        name_en="Termez",
        country="Узбекистан",
        center=(67.2832, 37.2442),
        bbox=(67.23, 37.20, 67.32, 37.26),
        wiki_title="Термез",
    ),
    "navoiy": City(
        id="navoiy",
        name="Навои",
        name_en="Navoiy",
        country="Узбекистан",
        center=(65.3734, 40.1035),
        bbox=(65.26, 40.07, 65.43, 40.13),
        wiki_title="Навои (город)",
    ),
    "jizzakh": City(
        id="jizzakh",
        name="Джизак",
        name_en="Jizzakh",
        country="Узбекистан",
        center=(67.8234, 40.1332),
        bbox=(67.76, 40.09, 67.91, 40.18),
        wiki_title="Джизак",
    ),
    "guliston": City(
        id="guliston",
        name="Гулистан",
        name_en="Guliston",
        country="Узбекистан",
        center=(68.7759, 40.4960),
        bbox=(68.71, 40.47, 68.82, 40.57),
        wiki_title="Гулистан",
    ),
    "nurafshon": City(
        id="nurafshon",
        name="Нурафшон",
        name_en="Nurafshon",
        country="Узбекистан",
        center=(69.3578, 41.0429),
        bbox=(69.31, 40.98, 69.38, 41.07),
        wiki_title="Нурафшон (город)",
    ),
}


def get_city(city_id: str) -> City:
    try:
        return CITIES[city_id]
    except KeyError:
        raise ValueError(f"Unknown city '{city_id}'. Known: {', '.join(CITIES)}") from None
