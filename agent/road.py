"""The road of an incident. The agent knows no road by itself: the control room draws one with "New incident area",
and its 5 parts (road_parts) and its places (incidents.places) come from the database.

places goes from the start of the road to its end. Families name them, and the km tells us where that is:
    [{"name": "Naran", "km": 0}, {"name": "Jalkhad", "km": 42}, ..., {"name": "Babusar Top", "km": 70}]
The first and last place can also have "also": other names for that end, and towns further that way.
"""
import re

# The example road of supabase/2_example.sql. Also for --pretend, --try and the tests.
NARAN = [
    {"name": "Naran", "km": 0, "also": ["Kaghan", "Balakot", "Mansehra", "Abbottabad", "Islamabad", "Rawalpindi", "Lahore",
                                        "ناران", "کاغان", "بالاکوٹ", "مانسہرہ", "اسلام آباد", "لاہور"]},
    {"name": "Batakundi", "km": 18},
    {"name": "Jalkhad", "km": 42},
    {"name": "Lulusar", "km": 54},
    {"name": "Babusar Top", "km": 70, "also": ["Babusar", "Chilas", "Gilgit", "Hunza", "Skardu",
                                               "بابوسر", "چلاس", "گلگت", "ہنزہ", "سکردو"]},
]


def places_of(incident: dict) -> list[dict]:
    """The places on this flood's road. A flood without any is the example, from before the control room could add roads."""
    return sorted(incident.get("places") or NARAN, key=lambda p: p["km"])


def towards(direction: str | None, places: list[dict]) -> str | None:
    """Which end they were driving to, or None if it is not clear. "Chilas" and "babusar side" both mean Babusar Top."""
    said = " ".join((direction or "").casefold().split())
    ends = [end["name"] for end in (places[0], places[-1]) if any(_means(said, name) for name in (end["name"], *end.get("also", ())))]
    return ends[0] if len(ends) == 1 else None


def _means(said: str, name: str) -> bool:
    name = " ".join(name.casefold().split())
    # "back to Kalam" names Kalam. "Babusar" is short for "Babusar Top"
    return bool(re.search(rf"\b{re.escape(name)}\b", said)) or (len(said) > 3 and name.startswith(said + " "))


def on_this_road(world: dict) -> dict:
    """The road settings for score_road and check_report."""
    places = places_of(world["incident"])
    return {"road_parts": world["road_parts"], "road_from": places[0]["name"], "road_to": places[-1]["name"]}
