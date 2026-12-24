"""check_report. Owner: Saria. Normal Python, no AI."""
from agent.tools.score_road import score_road


def check_report(reports: list[dict], searches: list[dict], started_at: str, **road) -> str | None:
    """Return the id of the one report Ayesha should check next, or None.

    For each report that is not checked: score the road with it and without it.
    If the best part changes, that report is worth a phone call.
    If several would change it, return the one with the most people, then the oldest.
    road: the same road settings that score_road gets, such as road_parts, road_from and road_to.
    """

    def best(rows: list[dict]) -> set[int]:
        scores = score_road(rows, searches, started_at, **road)
        # Several parts can share first place: with no checked reports, every part is equal.
        return {i for i, score in enumerate(scores) if max(scores) - score < 1e-9}

    now = best(reports)  # score_road uses only the checked ones
    # score_road leaves out found groups and reports without a time or place, so those never change the best part.
    worth_a_call = [r for r in reports if not r["checked"] and best([{**q, "checked": True} if q is r else q for q in reports]) != now]
    if not worth_a_call:
        return None
    return min(worth_a_call, key=lambda r: (-(r.get("people_count") or 1), r.get("created_at") or ""))["id"]
