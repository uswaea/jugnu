"""score_road. Owner: Saria. Normal Python, no AI.

It works for any road, reports, times and speeds. Our own road and speeds are only the defaults:

    score_road(reports, searches, started_at)
    score_road(reports, searches, started_at, road_parts=rows, slowest=30, usual=50, fastest=80)
"""
import re
from datetime import datetime, timedelta, timezone

# Naran to Babusar: 70 km in 5 parts. The same fields as the road_parts table.
OUR_ROAD = [{"number": n, "start_km": 14 * (n - 1), "end_km": 14 * n} for n in range(1, 6)]
PAKISTAN = timezone(timedelta(hours=5))


def score_road(
    reports: list[dict],
    searches: list[dict],
    started_at: str,
    *,
    road_parts: list[dict] = OUR_ROAD,  # any number of parts, of any length, that follow each other
    road_start: str = "Naran",          # the town at the first km. Driving towards it means driving back
    slowest: float = 15,                # km/h
    usual: float = 25,
    fastest: float = 35,
    shared: float = 0.15,               # spread over the whole road, because a report can be wrong
    missed: float = 0.3,                # chance that a search sees nobody although they are there
) -> list[float]:
    """Return one score for each road part, in order. They add up to 100.

    1. For each checked report, work out how far they could have driven before the flood.
    2. Add the reports together. A group of 3 counts 3 times as much as one person.
    3. Spread the shared part over the whole road by length, so no part is ever 0.
    4. Multiply a part by missed for each finished search that found nobody there.
    5. Make the scores add up to 100.
    """
    if not road_parts:
        raise ValueError("The road needs at least one part")
    if not (0 <= slowest <= usual <= fastest and slowest < fastest):
        raise ValueError("Speeds must go from slowest to usual to fastest")
    if not (0 < shared <= 1 and 0 < missed <= 1):
        raise ValueError("shared and missed must be above 0 and at most 1")

    parts = sorted(road_parts, key=lambda p: p["number"])
    lengths = [float(p["end_km"]) - float(p["start_km"]) for p in parts]
    borders = [float(p["start_km"]) for p in parts[1:]]  # where one part ends and the next begins

    totals = [0.0] * len(parts)
    for r in reports:
        # Without a time and a place, a report cannot say anything about the road.
        if not r["checked"] or r["state"] not in ("open", "seen") or not r.get("last_time") or r.get("last_km") is None:
            continue
        hours = max(0.0, (_time(started_at) - _time(r["last_time"])).total_seconds() / 3600)
        back = road_start.lower() in (r.get("direction") or "").lower()
        chances = _chances(float(r["last_km"]), hours, back, borders, (slowest, usual, fastest))
        for i, chance in enumerate(chances):
            totals[i] += chance * (r.get("people_count") or 1)

    people = sum(totals)
    scores = []
    for total, length in zip(totals, lengths):
        anywhere = length / sum(lengths)
        scores.append(shared * anywhere + (1 - shared) * total / people if people else anywhere)

    place = {p["number"]: i for i, p in enumerate(parts)}
    for s in searches:
        if s["state"] == "done" and s["checked_count"] == 0:  # None means not counted yet, never 0
            scores[place[s["part_number"]]] *= missed

    return [100 * s / sum(scores) for s in scores]


def _chances(start: float, hours: float, back: bool, borders: list[float], speeds: tuple) -> list[float]:
    """The chance that this group was in each part when the flood started. Adds up to 1."""

    def before(km: float) -> float:
        """The chance that they were before this point on the road."""
        if hours == 0:
            return float(start < km)
        if back:
            return 1 - _slower_than((start - km) / hours, *speeds)
        return _slower_than((km - start) / hours, *speeds)

    # Past either end of the road counts in the first or last part.
    edges = [0.0] + [before(km) for km in borders] + [1.0]
    return [after - first for first, after in zip(edges, edges[1:])]


def _slower_than(speed: float, slowest: float, usual: float, fastest: float) -> float:
    """The chance that they drove slower than this. The usual speed is the most likely one."""
    if speed <= slowest:
        return 0.0
    if speed >= fastest:
        return 1.0
    if speed < usual:
        return (speed - slowest) ** 2 / ((fastest - slowest) * (usual - slowest))
    return 1 - (fastest - speed) ** 2 / ((fastest - slowest) * (fastest - usual))


def _time(text: str) -> datetime:
    """Read a Supabase time. Python 3.10 cannot read a Z or every length of split second."""
    time = datetime.fromisoformat(re.sub(r"\.\d+", "", text).replace("Z", "+00:00"))
    return time if time.tzinfo else time.replace(tzinfo=PAKISTAN)
