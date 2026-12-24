"""propose_search. Owner: Laiba."""


def propose_search(scores: list[float]) -> dict:
    """Pick the road part with the highest score. The agent saves it as "suggested" and waits for approval."""
    best = max(range(5), key=lambda i: scores[i])
    return {"part_number": best + 1, "reason": f"Part {best + 1} is the most likely, at {round(scores[best])}%."}
