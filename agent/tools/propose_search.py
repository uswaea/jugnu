"""propose_search. Owner: Laiba."""
from datetime import timedelta, timezone

from agent.tools.score_road import SPEEDS, _time, travel

PAKISTAN = timezone(timedelta(hours=5))
CAR = (15, 35)          # km/h, the same as in score_road
NOBODY_NEW = 0.3        # a part where we looked again and saw nobody new is less useful to search, but never 0


def propose_search(scores: list[float], searches: list[dict] = (), because: str = "") -> dict:
    """Pick the road part to search. The agent saves it as "suggested" and waits for approval."""
    return search_choices(scores, searches, because)[0]


def search_choices(scores: list[float], searches: list[dict] = (), because: str = "") -> list[dict]:
    """The searches that make sense now, best first. The agent chooses one of them.

    Usually there is one: the part with the highest score. When some people were seen but others are still missing,
    there are two: look in the same part again, or go on to the next one.
    searches: only finished ones that a person counted, oldest first.
    Every reason starts with "Part N ", so the agent can tell its own suggestion from a part that Ayesha chose.
    """
    most, again, last_seen = {}, {}, None
    for s in searches:
        part, count = s["part_number"], s["checked_count"]
        if count > most.get(part, 0):
            most[part], last_seen = count, part
        elif count:  # the same people again. An empty search is already in the score
            again[part] = again.get(part, 0) + 1

    parts = range(1, len(scores) + 1)
    worth = {p: scores[p - 1] * NOBODY_NEW ** again.get(p, 0) for p in parts}
    order = sorted(parts, key=lambda p: -worth[p])
    chosen = [order[0]]
    if last_seen:
        chosen.append(last_seen if last_seen != order[0] else order[1])

    empty = searches[-1]["part_number"] if searches and searches[-1]["checked_count"] == 0 else None
    if empty:
        because = f"Nobody was seen in part {empty}, so that part is less likely now."

    def reason(p: int) -> str:
        if p in most:
            seen = f"{most[p]} {'person was' if most[p] == 1 else 'people were'} seen there and others are still missing."
            return f"Part {p} again: {seen}" + (f" It was already searched {again[p] + 1} times." if p in again else "")
        top = scores[p - 1] == max(scores)
        return f"Part {p} is the {'' if top else 'next '}most likely, at {round(scores[p - 1])}%. {because if p == order[0] else ''}".strip()

    return [{"part_number": p, "view": "thermal", "reason": reason(p)} for p in chosen]


def why_there(reports: list[dict], started_at: str, road_parts: list[dict]) -> str:
    """One sentence for Ayesha: how far the biggest group could have got. Reports must have a time and a place."""
    if not reports:
        return ""
    r = max(reports, key=lambda r: r.get("people_count") or 1)
    last, began = _time(r["last_time"]), _time(started_at)
    hours, km = (began - last).total_seconds() / 3600, float(r["last_km"])
    who, place = r.get("people") or "They", r.get("last_place") or f"km {km:g}"
    if hours <= 0:
        return f"{who}: last heard from at {place}, after the incident started."
    how = travel(r.get("vehicle"))
    slow, fast = SPEEDS.get(how, CAR)
    start, end = min(float(p["start_km"]) for p in road_parts), max(float(p["end_km"]) for p in road_parts)
    if slow * hours > max(end - km, km - start):
        return f"{who}: last heard from {hours:.0f} hours before the incident, so they may have left this road. Please check the time."
    return f"{who}: last heard from at {place} at {_clock(last)}. {how.capitalize()}, that is {slow * hours:.0f} to {fast * hours:.0f} km by {_clock(began)}."


def _clock(time) -> str:
    return time.astimezone(PAKISTAN).strftime("%I:%M %p").lstrip("0").lower()
