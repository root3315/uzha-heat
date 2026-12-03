"""The results table of README.md and README.ru.md, made from the published data so it never drifts from the site.

Reads web/public/data: cities.json and <city>.json (statistical model, Landsat scenes), physics.json (energy-balance
model, where published) and country.json (MODIS 1 km heat island by day and by night).

Usage (from the project root):
    python -m pipeline.readme_table            # print the English table
    python -m pipeline.readme_table --lang ru  # print the Russian one
    python -m pipeline.readme_table --write    # put both between the markers in README.md and README.ru.md
"""
import argparse
import json
import sys
from pathlib import Path
from typing import Optional

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "web" / "public" / "data"
READMES = {"en": ROOT / "README.md", "ru": ROOT / "README.ru.md"}
START, END = "<!-- results-table:start -->", "<!-- results-table:end -->"
DASH = "—"

TEXTS = {
    "en": {
        "header": ("City", "Model R², spatial CV", "Model MAE, °C", "Physics R² / MAE, °C",
                   "Heat island day / night, °C (MODIS 1 km)", "Landsat scenes"),
        "note": ("Model: XGBoost per city, 5 folds of held-out 2 km blocks. Physics: energy balance alone, out of fold, "
                 "published only where R² inside the city reaches 0.4. Heat island: country view, median of urban "
                 "MODIS pixels minus a rural ring 2–10 km out, about 10:30 and 01:30; the country view holds {count} "
                 "cities."),
    },
    "ru": {
        "header": ("Город", "R² модели, пространственная CV", "MAE модели, °C", "R² / MAE физики, °C",
                   "Остров тепла день / ночь, °C (MODIS 1 км)", "Снимков Landsat"),
        "note": ("Модель: XGBoost для каждого города, 5 фолдов отложенных блоков 2 км. Физика: модель "
                 "энергобаланса без поправки, вне обучения, публикуется только при R² в черте города не ниже 0,4. Остров тепла: "
                 "обзор страны, медиана городских пикселей MODIS минус сельское кольцо 2–10 км, около 10:30 и 01:30; "
                 "в обзоре страны {count} городов."),
    },
}


def _read(path: Path) -> Optional[dict]:
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def city_rows(data_dir: Path = DATA_DIR) -> list:
    """One row per published city, in the site's order; None where a figure is not published."""
    physics = _read(data_dir / "physics.json") or {}
    country = {c["id"]: c for c in (_read(data_dir / "country.json") or {}).get("cities", [])}
    rows = []
    for entry in _read(data_dir / "cities.json") or []:
        document = _read(data_dir / f"{entry['id']}.json") or {}
        model = document.get("model", {})
        skill = physics.get(entry["id"], {}).get("skill", {}).get("physics")
        heat = country.get(entry["id"], {})
        rows.append({
            "id": entry["id"],
            "name": {"en": entry.get("nameEn", entry["id"]), "ru": entry.get("name", entry["id"])},
            "r2": model.get("r2Cv"),
            "mae": model.get("maeCv"),
            "physics": (skill["r2"], skill["mae"]) if skill else None,
            "day": (heat.get("day") or {}).get("suhi"),
            "night": (heat.get("night") or {}).get("suhi"),
            "scenes": document.get("period", {}).get("lstScenes"),
        })
    return rows


def country_count(data_dir: Path = DATA_DIR) -> int:
    return len((_read(data_dir / "country.json") or {}).get("cities", []))


def _number(value: Optional[float], digits: int, lang: str, signed: bool = False) -> str:
    if value is None:
        return DASH
    text = f"{value:+.{digits}f}" if signed else f"{value:.{digits}f}"
    text = text.replace("-", "−")
    return text.replace(".", ",") if lang == "ru" else text


def markdown(rows: list, country_cities: int, lang: str) -> str:
    texts = TEXTS[lang]
    lines = ["| " + " | ".join(texts["header"]) + " |", "|" + "---|" * len(texts["header"])]
    for row in rows:
        physics = (f"{_number(row['physics'][0], 2, lang)} / {_number(row['physics'][1], 1, lang)}"
                   if row["physics"] else DASH)
        heat = f"{_number(row['day'], 1, lang, True)} / {_number(row['night'], 1, lang, True)}"
        scenes = str(row["scenes"]) if row["scenes"] is not None else DASH
        cells = (row["name"][lang], _number(row["r2"], 2, lang), _number(row["mae"], 1, lang), physics, heat, scenes)
        lines.append("| " + " | ".join(cells) + " |")
    return "\n".join(lines) + "\n\n" + texts["note"].format(count=country_cities)


def replace_block(text: str, table: str) -> str:
    """`text` with the part between the markers replaced by `table`; the markers must be there once."""
    if text.count(START) != 1 or text.count(END) != 1 or text.index(START) > text.index(END):
        raise ValueError(f"expected one {START} … {END} block")
    head, rest = text.split(START)
    _, tail = rest.split(END)
    return f"{head}{START}\n{table}\n{END}{tail}"


def write_readme(path: Path, table: str) -> None:
    raw = path.read_bytes().decode("utf-8")
    eol = "\r\n" if "\r\n" in raw else "\n"  # keep the file's line endings
    text = replace_block(raw.replace("\r\n", "\n"), table)
    path.write_bytes(text.replace("\n", eol).encode("utf-8"))


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--lang", choices=list(TEXTS), default="en")
    parser.add_argument("--write", action="store_true", help="update README.md and README.ru.md in place")
    args = parser.parse_args()
    rows, count = city_rows(), country_count()
    if not args.write:
        print(markdown(rows, count, args.lang))
        return
    for lang, path in READMES.items():
        write_readme(path, markdown(rows, count, lang))
        print(f"written: {path}")


if __name__ == "__main__":
    main()
