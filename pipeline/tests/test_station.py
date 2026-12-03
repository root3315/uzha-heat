import gzip
from datetime import datetime, timezone

from pipeline.uzha.station import overpass_comparison, parse_meteostat, summer_comparison, utc_stamp


def csv_gz(lines: list) -> bytes:
    return gzip.compress(("\n".join(lines) + "\n").encode())


def test_parse_meteostat_reads_utc_hours_and_converts_wind():
    hours = parse_meteostat(csv_gz(["2024-07-01,5,33.0,10.0,25,0.0,,180,18.0,,1003.0,,1", "2024-07-01,6,,,,,,,,,,,"]))
    assert hours["2024-07-01T05:00"] == {"t": 33.0, "rh": 25.0, "wind": 5.0}
    assert hours["2024-07-01T06:00"]["t"] is None


def test_utc_stamp_rounds_to_the_nearest_hour():
    assert utc_stamp(datetime(2024, 7, 1, 5, 50, tzinfo=timezone.utc)) == "2024-07-01T06:00"


def series(times, temps):
    n = len(times)
    return {"time": times, "temperature_2m": temps, "dew_point_2m": [10.0] * n, "wind_speed_10m": [2.0] * n}


def test_overpass_comparison_counts_each_day_once_and_signs_the_bias_era5_minus_station():
    s = series(["2024-07-01T11:00", "2024-07-02T11:00"], [32.0, 30.0])
    station = {"2024-07-01T06:00": {"t": 33.0, "rh": 30.0, "wind": 3.0}, "2024-07-02T06:00": {"t": 31.0, "rh": 30.0, "wind": 1.0}}
    moments = [datetime(2024, 7, 1, 5, 50, tzinfo=timezone.utc), datetime(2024, 7, 1, 5, 51, tzinfo=timezone.utc),
               datetime(2024, 7, 2, 5, 50, tzinfo=timezone.utc)]
    result = overpass_comparison(s, station, moments)
    assert result["airC"]["n"] == 2
    assert result["airC"]["bias"] == -1.0
    assert result["windMs"]["bias"] == 0.0


def test_summer_comparison_matches_local_hours_to_utc_and_takes_daily_maxima():
    s = series(["2024-07-01T10:00", "2024-07-01T15:00", "2024-05-01T10:00"], [30.0, 36.0, 20.0])
    station = {"2024-07-01T05:00": {"t": 31.0, "rh": None, "wind": None}, "2024-07-01T10:00": {"t": 38.0, "rh": None, "wind": None}}
    result = summer_comparison(s, station)
    assert result["airC"]["n"] == 2
    assert result["airMaxC"] == {"n": 1, "era5": 36.0, "station": 38.0, "bias": -2.0, "mae": 2.0}
