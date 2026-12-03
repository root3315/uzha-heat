"""A weather station against the ERA5 weather the model is driven by.

The physics model takes its air temperature, humidity and wind from ERA5 (one 25 km point per city). The station
check compares those inputs with what a real station measured at the same hours: at the Landsat overpasses the model
is solved for, and over every summer hour. Station data: Meteostat bulk hourly CSV (UTC), columns
date, hour, temp, dwpt, rhum, prcp, snow, wdir, wspd (km/h), wpgt, pres, tsun, coco.
"""
import csv
import gzip
import io
import math
from datetime import datetime, timedelta, timezone

from .weather import LOCAL_OFFSET, MONTHS, YEARS, local_hour

KMH_TO_MS = 1 / 3.6


def parse_meteostat(raw: bytes) -> dict:
    """Station hours as {"YYYY-MM-DDTHH:00" in UTC: {"t": °C, "rh": %, "wind": m/s}}; empty values are None."""
    rows = csv.reader(io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(raw)), encoding="utf-8"))
    num = lambda s: float(s) if s not in ("", None) else None
    hours = {}
    for row in rows:
        if len(row) < 9:
            continue
        date, hour = row[0], int(row[1])
        wind = num(row[8])
        hours[f"{date}T{hour:02d}:00"] = {"t": num(row[2]), "rh": num(row[4]), "wind": None if wind is None else wind * KMH_TO_MS}
    return hours


def utc_stamp(moment: datetime) -> str:
    """The station's UTC hour nearest to a moment."""
    utc = moment.astimezone(timezone.utc).replace(tzinfo=None) if moment.tzinfo else moment
    rounded = (utc + timedelta(minutes=30)).replace(minute=0, second=0, microsecond=0)
    return rounded.strftime("%Y-%m-%dT%H:%M")


def _stats(pairs: list) -> dict | None:
    """Mean of each side, bias (ERA5 minus station) and mean absolute difference over (era5, station) pairs."""
    pairs = [(e, s) for e, s in pairs if e is not None and s is not None and math.isfinite(e) and math.isfinite(s)]
    if not pairs:
        return None
    n = len(pairs)
    return {
        "n": n,
        "era5": round(sum(e for e, _ in pairs) / n, 2),
        "station": round(sum(s for _, s in pairs) / n, 2),
        "bias": round(sum(e - s for e, s in pairs) / n, 2),
        "mae": round(sum(abs(e - s) for e, s in pairs) / n, 2),
    }


def _era5_rh(series: dict, i: int) -> float | None:
    from .weather import relative_humidity

    t, td = series["temperature_2m"][i], series["dew_point_2m"][i]
    return None if t is None or td is None else relative_humidity(t, td)


def overpass_comparison(series: dict, station: dict, moments: list) -> dict:
    """ERA5 against the station at the distinct overpass hours (one per day): air temperature, humidity, wind."""
    index = {stamp: i for i, stamp in enumerate(series["time"])}
    seen, pairs = set(), {"airC": [], "humidityPct": [], "windMs": []}
    for moment in moments:
        local, utc = local_hour(moment), utc_stamp(moment)
        if local in seen or local not in index or utc not in station:
            continue
        seen.add(local)
        i, s = index[local], station[utc]
        pairs["airC"].append((series["temperature_2m"][i], s["t"]))
        pairs["humidityPct"].append((_era5_rh(series, i), s["rh"]))
        pairs["windMs"].append((series["wind_speed_10m"][i], s["wind"]))
    return {key: _stats(values) for key, values in pairs.items()}


def _is_summer(stamp: str) -> bool:
    return int(stamp[:4]) in YEARS and int(stamp[5:7]) in MONTHS


def summer_comparison(series: dict, station: dict) -> dict:
    """ERA5 against the station over every summer hour both have: air temperature and the daily maximum."""
    hourly, daily = [], {}
    for i, local in enumerate(series["time"]):
        if not _is_summer(local):
            continue
        utc = (datetime.fromisoformat(local) - LOCAL_OFFSET).strftime("%Y-%m-%dT%H:%M")
        s = station.get(utc)
        e = series["temperature_2m"][i]
        if s is None or s["t"] is None or e is None:
            continue
        hourly.append((e, s["t"]))
        day = daily.setdefault(local[:10], [-math.inf, -math.inf])
        day[0], day[1] = max(day[0], e), max(day[1], s["t"])
    return {"airC": _stats(hourly), "airMaxC": _stats([tuple(v) for v in daily.values()])}
