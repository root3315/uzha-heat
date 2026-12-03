import json

import pytest

from pipeline.all import PYTHON, build_plan, describe, main, published_cities

PUBLISHED = ["tashkent", "samarkand", "namangan"]
KNOWN = ["tashkent", "samarkand", "bukhara"]


def _modules(plan) -> list:
    return [step.argv[2] if step.argv[:2] == (PYTHON, "-m") else " ".join(step.argv) for step in plan.steps]


def _commands(plan) -> list:
    return [step.command() for step in plan.steps]


def test_published_cities_keep_the_site_order(tmp_path):
    path = tmp_path / "cities.json"
    path.write_text(json.dumps([{"id": "bukhara"}, {"id": "tashkent"}]), encoding="utf-8")
    assert published_cities(path) == ["bukhara", "tashkent"]


def test_full_plan_runs_steps_in_dependency_order():
    plan = build_plan(PUBLISHED, KNOWN)
    modules = _modules(plan)
    order = ["pipeline.run", "pipeline.landcover", "pipeline.photo", "pipeline.validate", "pipeline.night",
             "pipeline.seb_check", "pipeline.seb_export", "pipeline.country", "pipeline.cv_check",
             "pipeline.plan_check", "pytest", "pipeline.readme_table", "npm ci", "npm test", "npm run build"]
    firsts = [modules.index(name) for name in order]
    assert firsts == sorted(firsts)
    assert modules[-3:] == ["npm ci", "npm test", "npm run build"]
    assert all(step.cwd == "web" for step in plan.steps[-3:])


def test_published_cities_the_pipeline_cannot_build_are_skipped_not_run():
    plan = build_plan(PUBLISHED, KNOWN)
    assert plan.cities == ("tashkent", "samarkand")
    assert plan.skipped == ("namangan",)
    assert not any("namangan" in command for command in _commands(plan))
    assert "bukhara" not in " ".join(_commands(plan))  # known, but not published


def test_every_city_gets_its_own_map_night_and_checks():
    commands = _commands(build_plan(PUBLISHED, KNOWN))
    for city in ("tashkent", "samarkand"):
        for module in ("run", "landcover", "photo", "night", "cv_check", "plan_check"):
            assert f"{PYTHON} -m pipeline.{module} --city {city}" in commands


def test_physics_only_for_the_published_physics_city():
    commands = _commands(build_plan(PUBLISHED, KNOWN))
    assert f"{PYTHON} -m pipeline.seb_check --city tashkent" in commands
    assert f"{PYTHON} -m pipeline.seb_export --city tashkent" in commands
    assert not any("seb_" in c and "samarkand" in c for c in commands)
    assert not any("seb_" in c for c in _commands(build_plan(PUBLISHED, KNOWN, ["samarkand"])))


def test_whole_run_rewrites_the_summaries_a_partial_one_does_not():
    whole = _commands(build_plan(PUBLISHED, KNOWN))
    assert f"{PYTHON} -m pipeline.validate --all --web" in whole
    assert f"{PYTHON} -m pipeline.country" in whole
    partial = _commands(build_plan(PUBLISHED, KNOWN, ["samarkand"]))
    assert f"{PYTHON} -m pipeline.validate --city samarkand" in partial
    assert not any("--web" in c or "pipeline.country" in c for c in partial)
    assert not any("tashkent" in c for c in partial)


def test_a_chosen_city_must_be_published_and_known():
    with pytest.raises(ValueError, match="namangan"):
        build_plan(PUBLISHED, KNOWN, ["namangan"])
    with pytest.raises(ValueError, match="bukhara"):
        build_plan(PUBLISHED, KNOWN, ["bukhara"])


def test_skip_download_runs_only_steps_on_the_published_data():
    modules = _modules(build_plan(PUBLISHED, KNOWN, offline=True))
    networked = {"pipeline.landcover", "pipeline.photo", "pipeline.validate", "pipeline.night", "pipeline.seb_check",
                 "pipeline.seb_export", "pipeline.country", "pipeline.buildings"}
    assert not networked & set(modules)
    commands = _commands(build_plan(PUBLISHED, KNOWN, offline=True))
    assert f"{PYTHON} -m pipeline.run --city tashkent --only model" in commands
    assert not any(c.startswith(f"{PYTHON} -m pipeline.run") and "--only" not in c for c in commands)


def test_buildings_are_opt_in_and_come_before_the_physics():
    assert "pipeline.buildings" not in _modules(build_plan(PUBLISHED, KNOWN))
    plan = build_plan(PUBLISHED, KNOWN, buildings=True)
    modules = _modules(plan)
    assert modules.index("pipeline.buildings") < modules.index("pipeline.seb_check")
    assert f"{PYTHON} -m pipeline.buildings --city tashkent --city samarkand" in _commands(plan)


def test_no_web_stops_before_npm():
    assert not any(step.argv[0] == "npm" for step in build_plan(PUBLISHED, KNOWN, web=False).steps)


def test_describe_numbers_every_step_and_names_the_skipped_cities():
    plan = build_plan(PUBLISHED, KNOWN)
    text = describe(plan)
    assert "skipped (published, but not in pipeline/uzha/cities.py): namangan" in text
    assert f"{len(plan.steps)}. site: build into web/dist" in text
    assert "(in web) npm run build" in text


def test_dry_run_prints_the_plan_and_runs_nothing(capsys, monkeypatch):
    monkeypatch.setattr("pipeline.all.run", lambda plan: pytest.fail("dry run ran a step"))
    main(["--dry-run", "--skip-download", "--no-web"])
    out = capsys.readouterr().out
    assert "pipeline.readme_table --write" in out and "npm" not in out
