"""Laiba's checks for the agent loop. From the main folder: python -m pytest agent/test_main.py
They use made-up data and made-up tools, so they need no internet, keys or videos."""
import pytest

from agent import main
from agent.main import Agent
from agent.pretend import PretendStore, tell_the_story, you_do_the_next_thing

DETAILS = {"people": "Hamza and 2 friends", "people_count": 3, "vehicle": "White Corolla", "last_place": "Naran",
           "last_km": 0, "last_time": "2026-08-10T14:10:00+05:00", "direction": "Babusar"}
COMPLETE = {"message": "hello", **DETAILS}


def fake_score(reports, searches, started_at, **road):
    return [5, 5, 47, 25, 18] if any(s["checked_count"] == 0 for s in searches) else [3, 3, 30, 53, 11]


@pytest.fixture(autouse=True)
def made_up_tools(monkeypatch):
    monkeypatch.setattr(main, "read_message", lambda text, started, sent, places: {**DETAILS, "last_time": None})
    monkeypatch.setattr(main, "score_road", fake_score)
    monkeypatch.setattr(main, "check_report", lambda reports, s, t, **road: next((r["id"] for r in reports if not r["checked"]), None))
    monkeypatch.setattr(main, "check_video", lambda path, view: 0 if "empty" in path else 3)


def world(*reports, searches=()):
    store = PretendStore()
    for r in reports:
        store.add("reports", r)
    for s in searches:
        store.add("searches", s)
    return store


def tools_used(store):
    return [s["tool"] for s in store.tables["agent_steps"]]


def test_the_whole_story_moves_from_part_4_to_part_3():
    store = tell_the_story()
    assert [s["part_number"] for s in store.tables["searches"]] == [4, 3]
    assert [s["checked_count"] for s in store.tables["searches"]] == [0, 3]
    assert tools_used(store)[-1] == "stop"


def test_an_answer_fills_in_the_missing_time(monkeypatch):
    monkeypatch.setattr(main, "read_message", lambda text, t, sent, places: {**DETAILS, "last_time": DETAILS["last_time"] if "2:10" in text else None})
    store = world({"message": "hello"})
    agent = Agent(store)
    agent.run_once()
    assert store.tables["reports"][0]["last_time"] is None
    store.tables["questions"][0]["answer"] = "2:10"
    agent.run_once()
    assert store.tables["reports"][0]["last_time"] == DETAILS["last_time"]
    assert len(store.tables["questions"]) == 1


def test_nothing_is_scored_or_suggested_before_ayesha_confirms():
    store = world(COMPLETE)
    Agent(store).run_once()
    assert store.scores == [20] * 5 and store.tables["searches"] == []
    assert store.tables["reports"][0]["needs_check"] and not store.tables["reports"][0]["checked"]


def test_it_never_approves_or_checks_its_own_count():
    store = world({**COMPLETE, "checked": True})
    agent = Agent(store)
    agent.run_once(), agent.run_once()
    assert [s["state"] for s in store.tables["searches"]] == ["suggested"]
    store.tables["searches"][0].update(state="approved", video_path="empty.mp4")
    agent.run_once()
    search = store.tables["searches"][0]
    assert (search["ai_count"], search["checked_count"], search["state"]) == (0, None, "approved")


def test_it_does_not_change_what_ayesha_typed():
    store = world({"message": "hello"})
    agent = Agent(store)
    agent.read({"report": {**store.tables["reports"][0], "vehicle": "Red Suzuki"}, "text": "hello", "mark": 1})
    assert store.tables["reports"][0]["vehicle"] is None  # it did not write over the car
    assert store.tables["reports"][0]["people_count"] == 3


def test_a_broken_video_is_tried_3_times_and_never_counted_as_0(monkeypatch):
    def broken(path, view):
        raise ValueError("broken")
    monkeypatch.setattr(main, "check_video", broken)
    search = {"part_number": 4, "state": "approved", "video_path": "bad.mp4"}
    store, clock = world({**COMPLETE, "checked": True}, searches=[search]), [0]
    agent = Agent(store, now=lambda: clock[0])
    for _ in range(6):
        agent.run_once()
        clock[0] += 31
    assert store.tables["searches"][0]["ai_count"] is None
    assert tools_used(store).count("check_video") == 1
    store.tables["searches"][0]["video_path"] = "empty.mp4"  # a new video gets a new try
    monkeypatch.setattr(main, "check_video", lambda path, view: 0)
    agent.run_once()
    assert store.tables["searches"][0]["ai_count"] == 0


def test_after_30_steps_it_asks_ayesha_and_goes_on_after_her_next_choice():
    store = world(*[{"message": "hello"}] * 40)
    agent = Agent(store)
    agent.run_once(), agent.run_once()
    assert len(tools_used(store)) == 31 and tools_used(store)[-1] == "ask_ayesha"
    store.tables["reports"][0]["checked"] = True
    agent.run_once()
    assert len(tools_used(store)) > 31


def test_it_stops_once_when_everyone_is_found_and_wakes_for_a_new_report():
    store = world({**COMPLETE, "checked": True, "state": "found"}, {})  # the second is an unused private link
    agent = Agent(store)
    agent.run_once(), agent.run_once()
    assert tools_used(store) == ["stop"]
    store.tables["reports"][1]["message"] = "hello"
    agent.run_once()
    assert "read_message" in tools_used(store)


def test_it_waits_when_enough_people_were_seen():
    done = {"part_number": 3, "state": "done", "ai_count": 3, "checked_count": 3}
    store = world({**COMPLETE, "checked": True}, searches=[done])
    Agent(store).run_once()
    assert len(store.tables["searches"]) == 1


def test_you_can_type_any_message_and_make_every_choice(monkeypatch):
    heard = []

    def read(text, started, sent, places):
        heard.append(text)
        return {**dict.fromkeys(DETAILS), "people": "Ali", "people_count": 1, "last_km": 10}

    monkeypatch.setattr(main, "read_message", read)
    monkeypatch.setattr("agent.pretend.a_video", lambda text: text)
    typed = iter(["Ali ka phone band hai", "pata nahi", "half past two", "14:30", "y", "2", "empty.mp4", "1", "y"])
    store = tell_the_story(next_thing=lambda s: you_do_the_next_thing(s, ask=lambda prompt: next(typed)))
    report, search = store.tables["reports"][0], store.tables["searches"][0]
    assert heard[0] == "Ali ka phone band hai" and "pata nahi" in heard[1]
    assert (report["people"], report["last_time"], report["state"]) == ("Ali", "2026-08-10T14:30:00+05:00", "found")
    assert (search["part_number"], search["ai_count"], search["checked_count"]) == (2, 0, 1)


def test_a_suggested_merge_still_counts_as_missing_until_ayesha_confirms_it():
    found = {**COMPLETE, "checked": True, "state": "found"}
    store = world(found, {**COMPLETE, "same_as": "reports-1"})
    agent = Agent(store)
    agent.run_once()
    assert "stop" not in tools_used(store)
    store.tables["reports"][1]["checked"] = True  # now it is merged
    agent.run_once()
    assert tools_used(store)[-1] == "stop"


def test_it_does_not_change_a_confirmed_report_but_tells_ayesha_what_the_family_wrote(monkeypatch):
    monkeypatch.setattr(main, "read_message", lambda text, t, sent, places: {**DETAILS})
    store = world({"message": "hello", "people": "Ali", "checked": True})
    store.add("questions", {"report_id": "reports-1", "question": "When?", "answer": "2:10"})
    Agent(store).run_once()
    assert store.tables["reports"][0]["last_time"] is None
    assert ["last contact 2:10 pm" in s["summary"] for s in store.tables["agent_steps"]] == [True]
    Agent(store).run_once()  # after a restart it does not say it again
    assert len(store.tables["agent_steps"]) == 1


def test_a_waiting_suggestion_follows_the_scores_but_not_over_ayeshas_choice(monkeypatch):
    store = world({**COMPLETE, "checked": True})
    agent = Agent(store)
    agent.run_once()
    monkeypatch.setattr(main, "score_road", lambda *a, **road: [4, 86, 4, 3, 3])
    agent.run_once()
    assert [s["part_number"] for s in store.tables["searches"]] == [2]
    store.tables["searches"][0]["part_number"] = 5  # Ayesha knows better
    agent.run_once()
    assert [s["part_number"] for s in store.tables["searches"]] == [5]


def test_supabase_gets_all_scores_at_once_and_demo_clips_are_not_downloaded(tmp_path, monkeypatch):
    calls = []

    class FakeDatabase:
        def rpc(self, name, values):
            calls.append((name, values))
            return self

        def execute(self):
            pass

    store = object.__new__(main.SupabaseStore)
    store.db, store.incident_id = FakeDatabase(), "i"
    store.save_scores([3, 3, 30, 53, 11])
    assert calls == [("save_scores", {"incident": "i", "scores": [3, 3, 30, 53, 11]})]
    monkeypatch.setattr(main, "CLIPS", tmp_path)
    (tmp_path / "clip.mp4").write_bytes(b"x")
    assert store.video_file("clip.mp4") == str(tmp_path / "clip.mp4")
