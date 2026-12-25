"""Checks for how the agent chooses, and for the loopholes we closed. From the main folder: python -m pytest agent/test_agent.py
They need no internet, keys or videos."""
from datetime import datetime, timedelta, timezone

import pytest

from agent import main
from agent.main import Agent
from agent.pretend import PretendStore
from agent.road import NARAN, towards
from agent.tools.check_video import OnlyThermal, TooDark

NOTHING = dict.fromkeys(main.DETAILS)
HAMZA = {"people": "Hamza and 2 friends", "people_count": 3, "vehicle": "White Corolla", "last_place": "Naran", "last_km": 0,
         "last_time": "2026-08-10T14:10:00+05:00", "direction": "Babusar"}
REPORT = {"message": "hello", **HAMZA, "checked": True}
SARA = {**REPORT, "people": "Sara", "people_count": 2, "vehicle": "Red jeep", "last_place": "Batakundi", "last_km": 20,
        "last_time": "2026-08-10T15:30:00+05:00"}


SWAT = [{"name": "Bahrain", "km": 0}, {"name": "Asrit", "km": 21.4}, {"name": "Kalam", "km": 35.5}]


class Clock:
    """One clock for everything, that the test moves by hand."""

    def __init__(self):
        self.time = datetime(2026, 8, 10, 12, 0, tzinfo=timezone.utc)  # 5 pm in Pakistan, one hour after the flood

    def __call__(self):
        return self.time

    def seconds(self):
        return self.time.timestamp()

    def wait(self, minutes):
        self.time += timedelta(minutes=minutes)


class Test:
    """The agent with made-up data. add() makes rows, run() lets the agent work, steps() shows what it did."""
    __test__ = False

    def __init__(self, reader=lambda *a: dict(NOTHING), chooser=None, places=NARAN):
        self.clock, self.reader, self.chooser = Clock(), reader, chooser
        self.store = PretendStore(self.clock, places)
        self.restart()

    def restart(self):
        self.agent = Agent(self.store, now=self.clock.seconds, clock=self.clock, reader=self.reader, chooser=self.chooser)

    def add(self, table, **row):
        self.store.add(table, row)
        self.clock.wait(1)
        return self.store.tables[table][-1]

    def search(self, part, count, **changes):
        return self.add("searches", part_number=part, state="done", checked_count=count, **changes)

    def run(self, minutes=0, times=1):
        for _ in range(times):
            self.clock.wait(minutes)
            self.agent.run_once()
        return self

    def tools(self):
        return [s["tool"] for s in self.store.tables["agent_steps"]]

    def last(self):
        return self.store.tables["agent_steps"][-1]["summary"]

    def suggested(self):
        return [s["part_number"] for s in self.store.tables["searches"] if s["state"] == "suggested"]


# LOOPHOLE 1: it stopped searching while people were missing

def test_the_same_people_seen_twice_are_not_counted_twice():
    t = Test()
    t.add("reports", **REPORT), t.add("reports", **SARA, state="open")
    t.search(4, 3), t.search(4, 3)  # 5 are missing, and the same 3 were seen two times
    t.run()
    assert len(t.suggested()) == 1


def test_villagers_do_not_stop_the_search_for_a_family_that_reported_later():
    t = Test()
    t.add("reports", **{**REPORT, "state": "found"})
    t.search(4, 5)  # Hamza's 3, and 2 villagers
    t.add("reports", **SARA)
    assert t.run().suggested() == [3]


def test_enough_people_seen_it_asks_ayesha_and_goes_on_after_30_minutes():
    t = Test()
    t.add("reports", **REPORT), t.search(4, 3)
    t.run(times=5)
    assert t.tools().count("ask_ayesha") == 1 and "Please mark them as found" in t.last() and t.suggested() == []
    t.restart(), t.run(minutes=5)
    assert t.tools().count("ask_ayesha") == 1 and t.suggested() == []  # it remembers after a restart
    t.run(minutes=30)
    assert len(t.suggested()) == 1


def test_2_of_3_seen_looks_there_once_more_and_then_goes_on():
    t = Test()
    t.add("reports", **REPORT), t.search(4, 2)
    assert t.run().suggested() == [4]
    t.store.tables["searches"][-1].update(state="done", checked_count=2)  # nobody new
    assert t.run().suggested() == [3]


def test_every_part_searched_and_nobody_seen_asks_ayesha_once():
    t = Test()
    t.add("reports", **REPORT)
    for part in (4, 3, 5, 1, 2):
        t.search(part, 0)
    t.run(times=3)
    assert t.tools().count("ask_ayesha") == 1 and len(t.suggested()) == 1


# LOOPHOLE 2: it ignored the direction

@pytest.mark.parametrize("text, end", [("Babusar", "Babusar Top"), ("chilas", "Babusar Top"), ("Hunza side", "Babusar Top"), ("گلگت", "Babusar Top"),
                                       ("Naran", "Naran"), ("back to Islamabad", "Naran"), ("ناران", "Naran"),
                                       (None, None), ("", None), ("north", None), ("Naran to Babusar", None)])
def test_which_end_of_the_road(text, end):
    assert towards(text, NARAN) == end


@pytest.mark.parametrize("text, end", [("Kalam", "Kalam"), ("back to bahrain", "Bahrain"), ("Balakot", None), ("Naran", None),
                                       ("Kalamabad", None), ("کالام", None)])
def test_another_road_uses_only_its_own_names(text, end):
    assert towards(text, SWAT) == end


@pytest.mark.parametrize("direction, best, behind", [("Chilas", 5, 2), ("Naran", 2, 5)])
def test_a_known_direction_from_the_middle_of_the_road(direction, best, behind):
    t = Test()
    t.add("reports", **{**REPORT, "last_km": 42, "last_time": "2026-08-10T15:00:00+05:00", "direction": direction})
    t.run()
    assert t.suggested() == [best] and t.store.scores[behind - 1] == pytest.approx(3)


# LOOPHOLE 3: nobody heard about a silent family

def test_a_family_that_does_not_answer_gets_a_call_after_5_minutes():
    t = Test(reader=lambda *a: {**HAMZA, "last_time": None})
    report = t.add("reports", message="hello")
    t.run(), t.run(minutes=4)
    assert not report["needs_check"] and t.tools() == ["read_message", "ask_family"]
    t.run(minutes=2, times=3)
    assert report["needs_check"] and t.tools().count("check_report") == 1 and "not answered" in t.last()


def test_a_family_that_already_said_they_do_not_know_is_called_and_not_asked_again():
    t = Test(reader=lambda *a: {**HAMZA, "last_time": None})
    report = t.add("reports", message="Hamza aur 2 dost\nLast contact: unknown\nPlace: Naran")
    t.run()
    assert t.store.tables["questions"] == [] and report["needs_check"]


# LOOPHOLE 4: a short Gemini failure lost a message

def test_when_gemini_fails_ayesha_is_told_and_the_message_is_read_later():
    down = [True]

    def reader(*a):
        if down[0]:
            raise ConnectionError("no internet")
        return dict(HAMZA)

    t = Test(reader)
    report = t.add("reports", message="hello")
    t.run(minutes=1, times=20)
    assert report["needs_check"] and len(t.tools()) == 1 and "read it yourself" in t.last()
    down[0] = False
    t.run(minutes=6)
    assert report["people"] == HAMZA["people"]


def test_a_message_is_not_lost_when_saving_fails(monkeypatch):
    t = Test(lambda *a: dict(HAMZA))
    report = t.add("reports", message="hello")
    update, broken = t.store.update, [True]

    def save(*a):
        if broken.pop() if broken else False:
            raise ConnectionError("no internet")
        update(*a)

    monkeypatch.setattr(t.store, "update", save)
    t.run(), t.run(minutes=1)
    assert report["people"] == HAMZA["people"]


# LOOPHOLE 6: it skipped messages and answers

def test_a_message_is_read_even_if_ayesha_typed_something_first():
    t = Test(lambda *a: dict(HAMZA))
    report = t.add("reports", message="hello", people="Hamza (from the call)")
    t.run()
    assert report["last_time"] == HAMZA["last_time"] and report["people"] == "Hamza (from the call)"
    assert t.store.tables["questions"] == []


def test_a_message_that_was_read_is_not_read_again_after_a_restart():
    reads = []
    t = Test(lambda *a: reads.append(1) or {**HAMZA, "last_time": None})
    t.add("reports", message="hello")
    t.run(), t.restart(), t.run()
    assert len(reads) == 1


# DARK AND NORMAL VIDEOS

def filmed(monkeypatch, problem):
    def check_video(path, view):
        raise problem("problem")
    monkeypatch.setattr(main, "check_video", check_video)
    t = Test()
    t.add("reports", **REPORT)
    search = t.add("searches", part_number=4, state="approved", view="normal", video_path="night.mp4")
    return t.run(times=3), search


def test_a_dark_video_gets_a_thermal_search_of_the_same_part(monkeypatch):
    t, search = filmed(monkeypatch, TooDark)
    new = t.store.tables["searches"][-1]
    assert (new["part_number"], new["view"], new["state"]) == (4, "thermal", "suggested") and "too dark" in new["reason"]
    assert search["ai_count"] is None and t.tools().count("check_video") == 1
    search["state"] = "done"  # Ayesha closed it without a count, so the score did not change
    t.run()
    assert t.suggested() == [4] and t.store.scores[3] == pytest.approx(53, abs=1)


def test_a_normal_video_asks_ayesha_to_count(monkeypatch):
    t, search = filmed(monkeypatch, OnlyThermal)
    assert t.tools().count("check_video") == 1 and "yourself" in t.store.tables["agent_steps"][0]["summary"]
    assert t.suggested() == [] and search["ai_count"] is None


# MERGING

def two_reports(t):
    first = t.add("reports", **{**REPORT, "checked": False})
    second = t.add("reports", **{**REPORT, "checked": False, "people": "Hamzah Khan"})
    return first, second


def test_it_suggests_merging_the_later_report_and_a_person_decides():
    t = Test()
    first, second = two_reports(t)
    t.run()
    assert (first["same_as"], second["same_as"], second["checked"]) == (None, first["id"], False)
    assert "merge_reports" in t.tools()


def test_when_ayesha_says_no_it_does_not_suggest_the_same_merge_again():
    t = Test()
    _, second = two_reports(t)
    t.run()
    second["same_as"] = None  # Not the same people
    t.run(times=3), t.restart(), t.run()
    assert second["same_as"] is None and t.tools().count("merge_reports") == 1


def test_it_never_merges_a_confirmed_report_or_different_people():
    t = Test()
    t.add("reports", **REPORT), t.add("reports", **REPORT), t.add("reports", **{**SARA, "checked": False})
    t.run()
    assert "merge_reports" not in t.tools()


def test_merged_reports_are_scored_and_counted_once():
    t = Test()
    first, second = two_reports(t)
    first["checked"] = True
    second.update(same_as=first["id"], checked=True)
    t.add("reports", **SARA)
    alone = Test()
    alone.add("reports", **REPORT), alone.add("reports", **SARA)
    assert t.run().store.scores == alone.run().store.scores
    assert main.size(main.still_missing(t.store.load())) == 5


def test_a_merged_group_is_still_searched_for_when_only_the_copy_was_confirmed():
    t = Test()
    first, second = two_reports(t)
    second.update(same_as=first["id"], checked=True)
    assert t.run().suggested() == [4]


# GEMINI CHOOSES

def busy(chooser):
    """Two different things to do: read a message, and count a video."""
    t = Test(lambda *a: {**HAMZA, "last_time": None}, chooser)
    t.add("reports", **REPORT), t.add("reports", message="hello")
    t.add("searches", part_number=4, state="approved", video_path="v.mp4")
    return t


def test_gemini_can_change_the_order_and_its_reason_is_shown(monkeypatch):
    monkeypatch.setattr(main, "check_video", lambda path, view: 0)
    asked = []

    def chooser(options, situation):
        asked.append([o.tool for o in options])
        return next(o for o in options if o.tool == "check_video") if len(asked) == 1 else options[0], "The next search depends on it."

    t = busy(chooser).run()
    assert asked[0] == ["read_message", "check_video", "score_road"] and t.tools()[0] == "check_video"
    assert t.store.tables["agent_steps"][0]["summary"].endswith("Why: The next search depends on it.")


def test_ayesha_sees_names_and_not_report_numbers():
    world = {"reports": [{"people": "Hamza"}, {"people": None}]}
    assert main.with_names("Report 1 is urgent, report 2 can wait, Report 9 too.", world) == "Hamza is urgent, this family can wait, this family too."


def test_with_one_thing_to_do_gemini_is_not_asked():
    def chooser(*a):
        raise AssertionError("nothing to choose")
    t = Test(lambda *a: {**HAMZA, "last_time": None}, chooser)
    t.add("reports", message="hello")
    assert t.run().tools() == ["read_message", "ask_family"]


def test_without_gemini_the_fixed_rules_go_on(monkeypatch):
    monkeypatch.setattr(main, "check_video", lambda path, view: 0)
    calls = []

    def chooser(*a):
        calls.append(1)
        raise ConnectionError("no internet")

    t = busy(chooser).run()
    assert t.tools()[0] == "read_message" and "check_video" in t.tools()
    assert len(calls) == 1  # it does not ask again for a minute, so nothing gets slow


def test_gemini_can_look_in_the_same_part_or_the_next_one():
    offered = []

    def chooser(options, situation):
        offered.extend(o.target["choice"]["part_number"] for o in options)
        return options[1], "Others may have walked on."

    t = Test(chooser=chooser)
    t.add("reports", **REPORT), t.search(4, 2), t.agent.run_once()
    assert offered == [4, 3] and t.suggested() == [3]


def test_the_step_limit_counts_from_the_last_time_a_person_did_something():
    t = Test(lambda *a: dict(HAMZA))
    for i in range(35):
        t.add("reports", message=f"family {i}", vehicle=f"car{i}", people=f"name{i}" * 3)
        t.run()
        t.store.tables["reports"][-1]["checked"] = True
    t.run()
    assert len(t.tools()) > 30 and "I have used" not in " ".join(s["summary"] for s in t.store.tables["agent_steps"])


def test_a_family_message_wakes_the_agent_when_it_is_paused():
    t = Test(lambda *a: dict(HAMZA))
    report = t.add("reports")
    t.run()
    t.agent.paused = True
    assert t.run().tools() == []
    report["message"] = "hello"
    assert t.run().tools()[0] == "read_message"
