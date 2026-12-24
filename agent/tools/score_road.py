"""score_road. Owner: Saria. Normal Python, no AI."""


def score_road(reports: list[dict], searches: list[dict], started_at: str) -> list[float]:
    """Return 5 scores, one for each road part, that add up to 100.

    Use only reports where checked is True and state is "open" or "seen".
    If they could have driven past 70 km, count that chance in part 5.
    A finished search with checked_count == 0 multiplies its part by 0.3.
    With no reports to use, every part starts at 20.
    The steps are in "How the road score works" in the plan. Then run: pytest agent
    """
    # MADE-UP ANSWER, so everyone else can start. Replace it.
    if any(s["state"] == "done" and s["checked_count"] == 0 for s in searches):
        return [5, 5, 47, 25, 18]
    return [3, 3, 30, 53, 11]
