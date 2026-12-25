"""Checks for how Gemini chooses. They pretend to be Gemini, so they need no internet and no keys."""
from types import SimpleNamespace

import pytest

pytest.importorskip("google.genai")
from agent import choose_tool as tool
from agent.choose_tool import Option, choose_tool, describe

OPTIONS = [Option("read_message", {"n": 1}, "Report 1 has a new message."), Option("propose_search", {"n": 2}, "Part 4."),
           Option("propose_search", {"n": 3}, "Part 3.")]


@pytest.fixture
def gemini(monkeypatch):
    def calls(name=None, **args):
        asked = {}

        def ask_gemini(contents, **config):
            asked.update(config, contents=contents)
            return SimpleNamespace(function_calls=[SimpleNamespace(name=name, args=args)] if name else None)

        monkeypatch.setattr(tool, "ask_gemini", ask_gemini)
        return asked
    return calls


def test_it_returns_what_gemini_chose_and_why(gemini):
    asked = gemini("propose_search", option="C", why="Part 4 was  searched twice.")
    assert choose_tool(OPTIONS, "situation") == (OPTIONS[2], "Part 4 was searched twice.")
    functions = asked["tools"][0].function_declarations
    assert [f.name for f in functions] == ["read_message", "propose_search"]  # only what is allowed now
    assert functions[1].parameters_json_schema["properties"]["option"]["enum"] == ["B", "C"]


@pytest.mark.parametrize("call", [dict(), dict(name="propose_search", option="Z", why=""), dict(name="propose_search", option="A", why=""),
                                  dict(name="approve_search", option="B", why=""), dict(name="read_message", why="")])
def test_a_choice_that_is_not_on_the_list_is_refused(gemini, call):
    gemini(**call)
    with pytest.raises(ValueError):
        choose_tool(OPTIONS, "situation")


@pytest.mark.parametrize("why", ["Part 3 is safe now.", "They are probably dead.", "He may have DROWNED"])
def test_it_never_shows_that_a_place_is_safe_or_a_person_is_dead(gemini, why):
    gemini("read_message", option="A", why=why)
    assert choose_tool(OPTIONS, "situation") == (OPTIONS[0], "")


def test_gemini_gets_no_names_phones_messages_or_links():
    private = {"message": "PRIVATE1", "people": "PRIVATE2", "phone": "PRIVATE3", "private_code": "PRIVATE4", "vehicle": "PRIVATE5",
               "last_place": "PRIVATE6"}
    report = {"id": "r", "people_count": 3, "state": "open", "checked": True, "last_time": None, "last_km": 0, "same_as": None, **private}
    world = {"reports": [report], "road_parts": [{"number": 1, "score": 20}],
             "searches": [{"part_number": 1, "state": "done", "checked_count": 0, "reason": "PRIVATE7"}]}
    text = describe(world, [report], {"r": 6})
    assert "PRIVATE" not in text and "3 people" in text and "waited 6 minutes" in text and "0 people seen" in text
