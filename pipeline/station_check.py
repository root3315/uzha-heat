"""Check the model's weather input (ERA5) against a weather station: Tashkent, WMO 38457, from Meteostat.

Writes web/public/data/station.json. Needs the network once (Meteostat bulk CSV, Landsat scene times, ERA5 via
Open-Meteo); the station file is cached under pipeline/cache/meteostat.

Usage (from the project root):
    python -m pipeline.station_check
"""
import json
import logging
from pathlib import Path

import requests

from .uzha.cities import get_city
from .uzha.station import overpass_comparison, parse_meteostat, summer_comparison
from .uzha.weather import PERIOD_LABEL, fetch_series, landsat_moments

log = logging.getLogger("uzha")

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / "cache" / "meteostat"
OUT = ROOT.parent / "web" / "public" / "data" / "station.json"

#: Tashkent station, as Meteostat lists it (WMO 38457): 41.27 N, 69.27 E, 489 m.
STATION = {"id": "38457", "name": "Tashkent", "nameRu": "Ташкент", "point": [69.2667, 41.2667], "elevationM": 489}
URL = "https://bulk.meteostat.net/v2/hourly/{id}.csv.gz"
SOURCE = "Meteostat (NOAA ISD and national services), CC BY-NC 4.0"


def station_bytes(station_id: str) -> bytes:
    path = CACHE / f"{station_id}.csv.gz"
    if not path.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        response = requests.get(URL.format(id=station_id), timeout=120)
        response.raise_for_status()
        path.write_bytes(response.content)
    return path.read_bytes()


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    city = get_city("tashkent")
    station = parse_meteostat(station_bytes(STATION["id"]))
    series = fetch_series(*city.center)
    moments = landsat_moments(city.bbox, PERIOD_LABEL)
    document = {
        "format": "uzha-station-1",
        "city": city.id,
        "station": STATION,
        "source": SOURCE,
        "era5Point": [round(v, 3) for v in series["point"]],
        "overpass": overpass_comparison(series, station, moments),
        "summer": summer_comparison(series, station),
    }
    OUT.write_text(json.dumps(document, ensure_ascii=False, indent=1), encoding="utf-8")
    log.info("written %s: %s", OUT, json.dumps(document["overpass"]["airC"]))


if __name__ == "__main__":
    main()
