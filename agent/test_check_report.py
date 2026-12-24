"""Saria's checks for check_report. From the main folder: python -m pytest agent"""
from agent.tools.check_report import check_report

FLOOD = "2026-08-10T16:00:00+05:00"


def report(id, time="14:10", people=3, checked=False, **changes):
    return {"id": id, "state": "open", "checked": checked, "people_count": people, "last_km": 0,
            "last_time": time and f"2026-08-10T{time}:00+05:00", "direction": None, **changes}


KNOWN = report("known", checked=True)  # part 4 is the best
EMPTY_4 = {"part_number": 4, "state": "done", "checked_count": 0}


def test_the_first_report_is_worth_a_call():
    assert check_report([report("a")], [], FLOOD) == "a"


def test_a_small_group_that_changes_nothing_is_not():
    assert check_report([KNOWN, report("a", "15:10", 1)], [], FLOOD) is None


def test_a_big_group_that_moves_the_light_is():
    assert check_report([KNOWN, report("a", "15:10", 9)], [], FLOOD) == "a"


def test_a_group_in_the_same_part_is_not():
    assert check_report([KNOWN, report("a", people=50)], [], FLOOD) is None


def test_several_give_the_most_people_then_the_oldest():
    small = report("small", "15:10", 9, created_at="2026-08-10T16:01:00+05:00")
    new = report("new", "15:10", 12, created_at="2026-08-10T16:09:00+05:00")
    old = report("old", "15:10", 12, created_at="2026-08-10T16:05:00+05:00")
    assert check_report([KNOWN, small, new, old], [], FLOOD) == "old"


def test_an_empty_search_can_make_a_report_matter():
    known, a = {**KNOWN, "people_count": 20}, report("a", "15:10", 11)
    assert check_report([known, a], [], FLOOD) is None
    assert check_report([known, a], [EMPTY_4], FLOOD) == "a"


def test_sharing_first_place_is_worth_a_call():
    start = report("start", "16:00", checked=True)  # they had only just left, so part 1
    end = report("end", "16:00", last_km=70)        # the same number of people in part 5
    assert check_report([start, end], [], FLOOD) == "end"


def test_found_groups_and_reports_without_a_time_or_place_are_not():
    rows = [report("found", state="found"), report("safe", state="safe"), report("time", None), report("place", last_km=None)]
    assert check_report(rows, [], FLOOD) is None


def test_any_road_and_the_reports_are_not_changed():
    road = {"road_parts": [{"number": 1, "start_km": 0, "end_km": 50}, {"number": 2, "start_km": 50, "end_km": 60}],
            "road_from": "Town A", "road_to": "Town B"}
    rows = [report("known", checked=True), report("a", people=9, last_km=20, direction="Town B")]
    before = [dict(r) for r in rows]
    assert check_report(rows, [], FLOOD, **road) == "a"
    assert check_report([rows[0], {**rows[1], "direction": "Town A"}], [], FLOOD, **road) is None
    assert rows == before
