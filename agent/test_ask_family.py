"""Khadija's checks for ask_family. From the main folder: python -m pytest agent/test_ask_family.py
They need no internet and no keys."""
import re

import pytest

from agent.tools.ask_family import QUESTIONS, ask_family, language

TIME = "2026-08-10T14:10:00+05:00"

MESSAGES = {
    "english": [
        "My brother Hamza left Naran in a white Corolla with two friends. They were going to Chilas.",
        "Bilal is stuck near Babusar Top in a red jeep, he was coming back to Naran. Last call was 3:15 pm",
        "5 students in a blue Hiace, we heard from them at Besal",
        "please help us",
        "My bhai Hamza was in Naran",
        "My brother علی left Naran in a white car",
        "Family missing, red car, Naran 2 pm",
    ],
    "roman urdu": [
        "Meri behan ka phone band hai, woh Naran se nikli thi.",
        "mera dost Usman apni family ke sath batta kundi mein tha subah 11 baje, kaali Prado",
        "Ali lapata hai",
        "MERE ABBU AUR AMMI JEEP MEIN THAY",
        "meri wife aur uncle ki car lake ke paas thi, please help",
        "Bilal woh Naran mein the, unka number nahi lag raha",
        "bhai Naran gaya tha white corolla main",
    ],
    "urdu": [
        "میرے ابو اور امی لال جیپ میں جل کھنڈ کے پاس تھے، آخری بار ڈیڑھ بجے بات ہوئی",
        "میرا بھائی حمزہ سفید Corolla میں ناران سے نکلا",
        "مدد کریں",
        "3 لوگ لاپتہ ہیں",
    ],
}


@pytest.mark.parametrize("expected, message", [(name, m) for name, messages in MESSAGES.items() for m in messages])
def test_it_asks_in_the_language_of_the_message(expected, message):
    assert language(message) == expected
    assert ask_family({"message": message, "last_time": None, "last_km": 0}) == QUESTIONS[expected]["time"]
    assert ask_family({"message": message, "last_time": TIME, "last_km": None}) == QUESTIONS[expected]["place"]


@pytest.mark.parametrize("message", [None, "", "0300 ... !!", "Hamza"])
def test_when_the_language_is_not_clear_it_asks_in_english(message):
    assert language(message) == "english"


def test_it_asks_only_for_what_is_missing():
    assert ask_family({}) == QUESTIONS["english"]["time"]  # one question at a time, and the time comes first
    assert ask_family({"last_time": TIME, "last_km": 0}) is None  # 0 km is Naran, not a missing place
    assert ask_family({"last_time": TIME, "last_km": 42.5}) is None


def test_the_same_report_always_gets_the_same_question():
    """The agent compares the text to know it already asked. If this breaks, a family is asked again and again."""
    before = {"message": "Ali lapata hai", "last_time": None, "last_km": None, "people": None}
    after = {**before, "people": "Ali", "vehicle": "White Corolla", "last_place": "Besal", "last_km": 42}
    assert ask_family(before) == ask_family(after)


def test_a_question_never_contains_an_answer():
    """Gemini reads the question with the answer, so a place or time in it could be written down as the family's."""
    for question in [q for questions in QUESTIONS.values() for q in questions.values()]:
        assert not re.search(r"\d|naran|batakundi|jalkhad|lulusar|babusar|ناران|بابوسر|subah|dopehar|shaam|raat|صبح|دوپہر|شام|رات", question.lower())
