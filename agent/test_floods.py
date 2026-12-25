"""Checks for a new flood on another road, and for several floods at once.
From the main folder: python -m pytest agent/test_floods.py
They need no internet, keys or videos."""
from types import SimpleNamespace

import pytest

from agent.main import Watch
from agent.road import NARAN, places_of
from agent.test_agent import SWAT, Test

BILAL = {"people": "Bilal", "people_count": 2, "vehicle": "White Corolla", "last_place": "Bahrain", "last_km": 0,
         "last_time": "2026-08-10T15:00:00+05:00", "direction": "Kalam"}


def test_the_whole_story_on_another_road():
    asked = []

    def reader(text, started_at, sent, places):
        asked.append([p["name"] for p in places])
        return dict(BILAL)

    t = Test(reader=reader, places=SWAT)
    report = t.add("reports", message="My brother left Bahrain at 3 for Kalam")
    t.run()
    assert asked == [["Bahrain", "Asrit", "Kalam"]] and report["needs_check"]
    report["checked"] = True
    t.run()
    # One hour at 15 to 35 km/h is 15 to 35 km, most likely 25. The parts are 7.1 km, so that is part 4
    assert t.suggested() == [4] and "15 to 35 km by 4:00 pm" in t.store.tables["searches"][0]["reason"]
    t.store.tables["searches"][0].update(state="done", checked_count=0)
    t.run()
    assert t.suggested() != [4] and min(t.store.scores) > 0


def test_the_direction_works_on_another_road():
    middle = {"message": "hello", **BILAL, "last_place": "Asrit", "last_km": 21.4, "last_time": "2026-08-10T15:30:00+05:00", "checked": True}
    up, down = Test(places=SWAT), Test(places=SWAT)
    up.add("reports", **middle), down.add("reports", **{**middle, "direction": "back to bahrain"})
    assert up.run().suggested()[0] > 3 > down.run().suggested()[0]


def test_an_old_flood_without_places_is_the_example_road():
    assert places_of({}) == places_of({"places": []}) == places_of({"places": None}) == NARAN


def test_places_are_put_in_the_order_of_the_road():
    assert [p["name"] for p in places_of({"places": SWAT[::-1]})] == ["Bahrain", "Asrit", "Kalam"]


@pytest.fixture
def watching():
    """floods: the active ones. looks: which flood's agent worked, in order. made: which agents were made."""
    w = SimpleNamespace(floods=[], looks=[], made=[], broken=set())

    def new_agent(flood):
        def run_once():
            w.looks.append(flood)
            if flood in w.broken:
                raise ConnectionError("no internet")
        w.made.append(flood)
        return SimpleNamespace(run_once=run_once)

    w.watch = Watch(lambda: [{"id": f, "name": f"Flood {f}"} for f in w.floods], new_agent)
    return w


def test_every_active_flood_is_watched(watching, capsys):
    watching.floods = ["a"]
    watching.watch.look()
    watching.floods = ["a", "b"]  # Ayesha marks a new incident area. People are still missing in a
    watching.watch.look(), watching.watch.look()
    assert watching.looks == ["a", "a", "b", "a", "b"]
    assert watching.made == ["a", "b"]  # one agent for each, so it remembers what it did
    assert capsys.readouterr().out.count("Watching Flood") == 2


def test_a_closed_flood_is_not_watched_and_can_open_again(watching, capsys):
    watching.floods = ["a", "b"]
    watching.watch.look()
    watching.floods = ["b"]
    watching.watch.look()
    assert watching.looks == ["a", "b", "b"] and "Stopped watching Flood a" in capsys.readouterr().out
    watching.floods = ["a", "b"]
    watching.watch.look()
    assert sorted(watching.looks[-2:]) == ["a", "b"]


def test_a_problem_in_one_flood_does_not_stop_the_other(watching):
    watching.floods, watching.broken = ["a", "b"], {"a"}
    watching.watch.look()
    assert watching.looks == ["a", "b"]


def test_without_a_flood_it_says_so_once_and_waits(watching, capsys):
    watching.watch.look(), watching.watch.look()
    assert capsys.readouterr().out.count("There is no active incident") == 1
    watching.floods = ["a"]
    watching.watch.look()
    assert watching.looks == ["a"]
