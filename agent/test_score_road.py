"""Saria's checks. From the main folder: pytest agent
The made-up version fails 3 of these 8. The real one must pass all of them."""
import pytest

from agent.tools.score_road import score_road

FLOOD = "2026-08-10T16:00:00+05:00"


def report(time="14:10", people=3, **changes):
    return {"id": "r", "state": "open", "checked": True, "people_count": people, "vehicle": "White Corolla",
            "last_km": 0, "last_time": f"2026-08-10T{time}:00+05:00", "direction": "Babusar", **changes}


def search(part, count):
    return {"part_number": part, "state": "done", "checked_count": count}


def rounded(*args):
    return [round(s) for s in score_road(*args, FLOOD)]


def test_example():
    assert rounded([report()], []) == [3, 3, 30, 53, 11]


def test_empty_search_dims_the_part():
    assert rounded([report()], [search(4, 0)]) == [5, 5, 47, 25, 18]


def test_a_later_call_means_a_shorter_drive():
    assert rounded([report("15:10")], []) == [4, 86, 4, 3, 3]


def test_bigger_groups_count_more():
    assert rounded([report("14:10", 3), report("15:10", 1)], []) == [3, 24, 23, 40, 9]


def test_reports_that_are_not_checked_change_nothing():
    assert rounded([report(), report("15:10", 9, checked=False)], []) == [3, 3, 30, 53, 11]


def test_found_people_change_nothing():
    assert rounded([report(), report("15:10", 9, state="found")], []) == [3, 3, 30, 53, 11]


def test_scores_add_up_to_100_and_no_part_is_zero():
    scores = score_road([report()], [search(4, 0), search(4, 0), search(3, 0)], FLOOD)
    assert sum(scores) == pytest.approx(100)
    assert min(scores) > 0


def test_no_checked_reports_means_every_part_is_equal():
    assert rounded([], []) == [20, 20, 20, 20, 20]


def test_people_on_foot_are_closer_than_people_in_a_car():
    for walking in ("on foot", "walking", "paidal", "پیدل"):
        assert rounded([report(vehicle=walking)], []) == [88, 3, 3, 3, 3]
    assert rounded([report(vehicle="Bus")], []) != rounded([report()], []) != rounded([report(vehicle="red motorbike")], [])
    for car in (None, "White Corolla", "blue Hiace", "Jeep"):
        assert rounded([report(vehicle=car)], []) == [3, 3, 30, 53, 11]
