"""Rebuild everything with one command: every published city, the country view, the checks and the website.

The cities are the ones the site publishes (web/public/data/cities.json) that pipeline/uzha/cities.py can build.
Steps run in order and stop at the first failure; each is an ordinary `python -m pipeline.<step>` or npm command,
printed before it runs, so any one can be rerun alone.

Usage (from the project root):
    python -m pipeline.all --dry-run              # print the plan, run nothing
    python -m pipeline.all                        # everything; downloads only what pipeline/cache/ lacks
    python -m pipeline.all --city andijan         # one city (repeat --city for more); no country view
    python -m pipeline.all --skip-download        # no network: refit the browser models from the published data,
                                                  # rerun the checks, the README table and the site
    python -m pipeline.all --buildings            # also the 3D buildings (~130 MB OSM extract, Microsoft footprints)
    python -m pipeline.all --no-web               # stop before npm
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, Optional

from .uzha.cities import CITIES

ROOT = Path(__file__).resolve().parent.parent
CITIES_JSON = ROOT / "web" / "public" / "data" / "cities.json"
# Cities whose energy-balance physics is published (physics.json); seb_check refuses the others.
PHYSICS_CITIES = ("tashkent",)
PYTHON = "python"  # placeholder in the plan, replaced by the running interpreter when a step runs


@dataclass(frozen=True)
class Step:
    title: str
    argv: tuple
    cwd: str = "."  # relative to the project root

    def command(self) -> str:
        return " ".join(self.argv)


@dataclass(frozen=True)
class Plan:
    steps: tuple
    cities: tuple
    skipped: tuple  # published, but not in pipeline/uzha/cities.py


def published_cities(path: Path = CITIES_JSON) -> list:
    return [entry["id"] for entry in json.loads(Path(path).read_text(encoding="utf-8"))]


def _module(title: str, module: str, *args: str) -> Step:
    return Step(title, (PYTHON, "-m", f"pipeline.{module}", *args))


def _per_city(cities: Iterable[str], title: str, module: str, *args: str) -> list:
    return [_module(f"{city}: {title}", module, "--city", city, *args) for city in cities]


def build_plan(published: list, known: Iterable[str], chosen: Optional[list] = None, *, offline: bool = False,
               buildings: bool = False, web: bool = True) -> Plan:
    """The steps for `chosen` cities (all published ones when None), in the order they depend on each other."""
    known = set(known)
    if chosen:
        unknown = [city for city in chosen if city not in published or city not in known]
        if unknown:
            raise ValueError(f"not a published city the pipeline knows: {', '.join(unknown)}")
        cities, skipped = list(chosen), []
    else:
        cities = [city for city in published if city in known]
        skipped = [city for city in published if city not in known]
    whole = not chosen  # every buildable city: the summaries that hold all cities are rewritten too

    steps = []
    if offline:
        steps += _per_city(cities, "browser model refit from the published cells", "run", "--only", "model")
    else:
        for city in cities:
            steps += [_module(f"{city}: map, model and model-<city>.json", "run", "--city", city),
                      _module(f"{city}: land cover picture", "landcover", "--city", city),
                      _module(f"{city}: satellite photo", "photo", "--city", city)]
        steps += ([_module("MODIS check for every city, site summary", "validate", "--all", "--web")] if whole
                  else _per_city(cities, "MODIS check (report only)", "validate"))
        steps += _per_city(cities, "night layer (MODIS Aqua)", "night")
        if buildings:
            steps.append(_module("3D buildings", "buildings", *[arg for city in cities for arg in ("--city", city)]))
        for city in (c for c in cities if c in PHYSICS_CITIES):
            steps.append(_module(f"{city}: physics check, physics.json", "seb_check", "--city", city))
            steps.append(_module(f"{city}: physics inputs for the browser", "seb_export", "--city", city))
        if whole:
            steps.append(_module("country view (MODIS 1 km)", "country"))
    steps += _per_city(cities, "spatial cross-validation check", "cv_check")
    steps += _per_city(cities, "planting ranking stability", "plan_check")
    steps.append(Step("pipeline unit tests", (PYTHON, "-m", "pytest", "pipeline/tests", "-q")))
    steps.append(_module("results table in README.md and README.ru.md", "readme_table", "--write"))
    if web:
        steps += [Step("site: install", ("npm", "ci"), "web"), Step("site: unit tests", ("npm", "test"), "web"),
                  Step("site: build into web/dist", ("npm", "run", "build"), "web")]
    return Plan(tuple(steps), tuple(cities), tuple(skipped))


def describe(plan: Plan) -> str:
    lines = [f"cities: {', '.join(plan.cities) or 'none'}"]
    if plan.skipped:
        lines.append(f"skipped (published, but not in pipeline/uzha/cities.py): {', '.join(plan.skipped)}")
    width = len(str(len(plan.steps)))
    for number, step in enumerate(plan.steps, 1):
        where = f"(in {step.cwd}) " if step.cwd != "." else ""
        lines.append(f"{number:>{width}}. {step.title}\n{' ' * (width + 2)}{where}{step.command()}")
    return "\n".join(lines)


def _executable(argv: tuple) -> list:
    head, *rest = argv
    if head == PYTHON:
        return [sys.executable, *rest]
    found = shutil.which(head)  # npm is npm.cmd on Windows
    if found is None:
        raise SystemExit(f"{head} not found on PATH")
    return [found, *rest]


def run(plan: Plan) -> None:
    env = {**os.environ, "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}
    started = time.monotonic()
    for number, step in enumerate(plan.steps, 1):
        print(f"\n[{number}/{len(plan.steps)}] {step.title}\n$ {step.command()}", flush=True)
        began = time.monotonic()
        code = subprocess.run(_executable(step.argv), cwd=ROOT / step.cwd, env=env).returncode
        if code != 0:
            raise SystemExit(f"step {number} failed (exit {code}): {step.command()}")
        print(f"done in {time.monotonic() - began:.0f} s", flush=True)
    print(f"\nall {len(plan.steps)} steps done in {(time.monotonic() - started) / 60:.1f} min")


def main(argv: Optional[list] = None) -> None:
    parser = argparse.ArgumentParser(prog="python -m pipeline.all", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--city", action="append", help="a published city id; repeat for several (default: all)")
    parser.add_argument("--skip-download", action="store_true",
                        help="no network: only the steps that read the published data in web/public/data")
    parser.add_argument("--buildings", action="store_true", help="also rebuild the 3D buildings (large downloads)")
    parser.add_argument("--no-web", action="store_true", help="skip npm ci, npm test and npm run build")
    parser.add_argument("--dry-run", action="store_true", help="print the plan and exit")
    args = parser.parse_args(argv)
    if args.skip_download and args.buildings:
        parser.error("--buildings downloads footprints: it cannot go with --skip-download")
    try:
        plan = build_plan(published_cities(), CITIES, args.city, offline=args.skip_download,
                          buildings=args.buildings, web=not args.no_web)
    except ValueError as error:
        parser.error(str(error))
    print(describe(plan), flush=True)
    if not args.dry_run:
        run(plan)


if __name__ == "__main__":
    main()
