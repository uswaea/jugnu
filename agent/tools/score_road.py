"""score_road. Owner: Saria. Normal Python, no AI.

It works for any road. No place names are written here: they come from the caller.

    score_road(reports, searches, started_at)
    score_road(reports, searches, started_at, road_parts=rows, road_from="Town A", road_to="Town B")
"""
import re
from datetime import datetime

# km/h on a mountain road, for people who were not in a car. Our own guesses, like the car's 15 to 35.
SPEEDS = {"on foot": (2, 5), "by bus": (10, 30), "by motorbike": (15, 40)}
WORDS = {
    "on foot": r"foot|walk|walking|walked|hiking|paidal|پیدل",
    "by bus": r"bus|buses|coaster|minibus|بس|کوسٹر",
    "by motorbike": r"bike|motorbike|motorcycle|moto|بائیک|موٹر ?سائیکل",
}

# Used only when no road is given: 5 parts of 14 km. The same fields as the road_parts table.
EXAMPLE_ROAD = [{"number": n, "start_km": 14 * (n - 1), "end_km": 14 * n} for n in range(1, 6)]


def score_road(
    reports: list[dict],
    searches: list[dict],
    started_at: str,
    *,
    road_parts: list[dict] = EXAMPLE_ROAD,  # any number of parts, of any length, that follow each other
    road_from: str | None = None,           # the place at the first km, to understand a report's direction
    road_to: str | None = None,             # the place at the last km
    speed_min: float = 15,                  # km/h, for a car, or when nobody knows. SPEEDS has the others
    speed_max: float = 35,
    shared: float = 0.15,                   # split equally, because a report can be wrong: 3 points for each of 5 parts
    missed: float = 0.3,                    # chance that a search sees nobody although they are there
) -> list[float]:
    """Return one score for each road part, in order. They add up to 100 and are not rounded.

    For each checked group that is still missing (merged reports are one group):
    1. Work out how far they could have driven before the flood.
    2. Give every part an equal small score, so no part is ever 0. Share out the rest by distance.
    3. Multiply a part by 0.3 for each finished search that found nobody there. Make it add up to 100 again.
    Then average the groups. A group of 3 counts 3 times as much as one person.
    """
    if not road_parts:
        raise ValueError("The road needs at least one part")
    if not 0 <= speed_min < speed_max:
        raise ValueError("speed_max must be higher than speed_min")
    if not (0 < shared <= 1 and 0 < missed <= 1):
        raise ValueError("shared and missed must be above 0 and at most 1")

    parts = sorted(road_parts, key=lambda p: p["number"])
    count = len(parts)
    left = [1.0] * count  # how much of each part's score is left after the empty searches
    place = {p["number"]: i for i, p in enumerate(parts)}
    for s in searches:
        if s["state"] == "done" and s["checked_count"] == 0:  # None means not counted yet, never 0
            left[place[s["part_number"]]] *= missed

    def after_searches(scores: list[float]) -> list[float]:
        lower = [s * part_left for s, part_left in zip(scores, left)]
        return [100 * s / sum(lower) for s in lower]

    groups = []  # (scores, people)
    for r in _one_for_each_group(reports):
        hours = max(0.0, (_time(started_at) - _time(r["last_time"])).total_seconds() / 3600)
        start = float(r["last_km"])
        ways = _ways(start, r.get("direction"), parts, road_from, road_to)
        slow, fast = SPEEDS.get(travel(r.get("vehicle")), (speed_min, speed_max))
        chances = [_chances(start, hours, back, parts, slow, fast) for back in ways]
        scores = [shared / count + (1 - shared) * sum(part) / len(ways) for part in zip(*chances)]
        groups.append((after_searches(scores), r.get("people_count") or 1))

    if not groups:
        return after_searches([1 / count] * count)
    people = sum(n for _, n in groups)
    return [sum(scores[i] * n for scores, n in groups) / people for i in range(count)]


def travel(vehicle: str | None) -> str:
    """How they were travelling: "on foot", "by bus", "by motorbike", or "by car" for everything else."""
    for way, words in WORDS.items():
        if re.search(rf"\b(?:{words})\b", vehicle or "", re.I):
            return way
    return "by car"


def _one_for_each_group(reports: list[dict]) -> list[dict]:
    """The reports to score. Reports that Ayesha merged (same_as) are the same people, so they count once."""
    row = {r["id"]: i for i, r in enumerate(reports)}
    group = list(range(len(reports)))
    for _ in reports:  # again and again, because a report can be merged into one that is merged too
        for i, r in enumerate(reports):
            if r.get("same_as") in row:
                main = row[r["same_as"]]
                group[i] = group[main] = min(group[i], group[main])

    found = {group[i] for i, r in enumerate(reports) if r["state"] not in ("open", "seen")}
    chosen = {}
    # The main report comes first. Its copy is used only when the main one cannot be scored, so nobody is lost.
    for i, r in sorted(enumerate(reports), key=lambda item: bool(item[1].get("same_as"))):
        # Without a time and a place, a report cannot say anything about the road.
        if r["checked"] and group[i] not in found and r.get("last_time") and r.get("last_km") is not None:
            chosen.setdefault(group[i], r)
    return list(chosen.values())


def _ways(start: float, direction: str | None, parts: list[dict], road_from: str | None, road_to: str | None) -> list[bool]:
    """Which ways they could have driven. True is back towards the first km."""
    towards = (direction or "").strip().lower()
    if towards and towards == (road_to or "").strip().lower():
        return [False]
    if towards and towards == (road_from or "").strip().lower():
        return [True]
    # Not known. At either end of the road there is only one way to go. Otherwise both ways count half.
    if start <= float(parts[0]["start_km"]):
        return [False]
    if start >= float(parts[-1]["end_km"]):
        return [True]
    return [False, True]


def _chances(start: float, hours: float, back: bool, parts: list[dict], speed_min: float, speed_max: float) -> list[float]:
    """The chance that this group was in each part when the flood started. Adds up to 1."""

    def before(km: float) -> float:
        """The chance that they were before this point on the road."""
        if hours == 0:
            return float(start < km)
        if back:
            return 1 - _slower_than((start - km) / hours, speed_min, speed_max)
        return _slower_than((km - start) / hours, speed_min, speed_max)

    # Past either end of the road counts in the first or last part.
    edges = [0.0] + [before(float(p["start_km"])) for p in parts[1:]] + [1.0]
    return [end - begin for begin, end in zip(edges, edges[1:])]


def _slower_than(speed: float, speed_min: float, speed_max: float) -> float:
    """The chance that they drove slower than this. The speed in the middle is the most likely one."""
    x = min(max((speed - speed_min) / (speed_max - speed_min), 0.0), 1.0)
    return 2 * x * x if x < 0.5 else 1 - 2 * (1 - x) ** 2


def _time(text: str) -> datetime:
    """Read a Supabase time. Python 3.10 cannot read a Z or every length of split second."""
    return datetime.fromisoformat(re.sub(r"\.\d+", "", text).replace("Z", "+00:00"))
