"""Saria's checks for merged reports. From the main folder: python -m pytest agent"""
import pytest

from agent.tools.check_report import check_report
from agent.tools.merge_reports import merge_reports
from agent.tools.score_road import score_road

FLOOD = "2026-08-10T16:00:00+05:00"


def report(id="a", people="Hamza and 2 friends", vehicle="White Corolla", km=0, time="14:10", **changes):
    return {"id": id, "state": "open", "checked": True, "people": people, "people_count": 3, "vehicle": vehicle, "last_km": km,
            "last_time": time and f"2026-08-10T{time}:00+05:00", "direction": None, "same_as": None, **changes}


@pytest.mark.parametrize("other, same", [
    (dict(), True),
    (dict(people="my brother hamzah", vehicle=None), True),                         # name + place
    (dict(people="Ali", vehicle="safed Toyota Corola"), True),                      # car + place
    (dict(km=40, time="15:30"), True),                                              # car + name
    (dict(people=None, vehicle="corolla", km=5, time="14:40"), True),               # exactly 5 km and 30 minutes
    (dict(people=None, km=5.1), False),                                             # only the car
    (dict(people=None, time="14:41"), False),
    (dict(people="Three friends", vehicle=None), False),                            # "friends" is not a name
    (dict(vehicle="Black Corolla"), False),                                         # clearly different cars
    (dict(vehicle="White Civic"), False),
    (dict(vehicle="Honda"), True),                                                  # only a brand, no clash: name + place
    (dict(vehicle="a white car"), True),
    (dict(vehicle="سفید کرولا"), True),                                              # Urdu letters: name + place decide
    (dict(vehicle="کالی گاڑی"), False),                                              # black
    (dict(people="Sara Khan", vehicle=None), False),
    (dict(people=None, vehicle=None, km=None, time=None), False),                   # nothing known is not a match
])
def test_same_people(other, same):
    first, second = report(), report("b", **other)
    assert merge_reports(first, second) is same
    assert merge_reports(second, first) is same


def test_a_shared_family_name_is_not_enough():
    assert merge_reports(report(people="Ali Khan", vehicle=None), report("b", people="Sara Khan", vehicle=None)) is False


def test_a_report_is_not_a_copy_of_itself():
    assert merge_reports(report(), report()) is False


OTHER = report("other", time="15:10", people_count=4)


def test_merged_people_count_once():
    once = score_road([report(), OTHER], [], FLOOD)
    assert score_road([report(), report("b", same_as="a"), OTHER], [], FLOOD) == pytest.approx(once)
    assert score_road([report("c", same_as="b"), report("b", same_as="a"), report(), OTHER], [], FLOOD) == pytest.approx(once)
    assert score_road([report(same_as="b"), report("b", same_as="a"), OTHER], [], FLOOD) == pytest.approx(once)
    assert score_road([report(), report("b"), OTHER], [], FLOOD) != pytest.approx(once)  # not merged


@pytest.mark.parametrize("main", [dict(checked=False), dict(time=None), dict(km=None)])
def test_nobody_is_lost_when_the_main_report_cannot_be_scored(main):
    rows = [report(**main), report("b", same_as="a"), OTHER]
    assert score_road(rows, [], FLOOD) == pytest.approx(score_road([report(), OTHER], [], FLOOD))


def test_a_found_group_is_found_in_both_reports():
    only_other = pytest.approx(score_road([OTHER], [], FLOOD))
    assert score_road([report(state="found"), report("b", same_as="a"), OTHER], [], FLOOD) == only_other
    assert score_road([report(), report("b", same_as="a", state="safe"), OTHER], [], FLOOD) == only_other


def test_no_call_for_a_copy_of_a_checked_report():
    big = dict(time="15:10", people_count=50, checked=False)
    assert check_report([report(), report("b", **big)], [], FLOOD) == "b"
    assert check_report([report(), report("b", same_as="a", **big)], [], FLOOD) is None
