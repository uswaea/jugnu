"""check_report. Owner: Saria."""


def check_report(reports: list[dict], searches: list[dict], started_at: str) -> str | None:
    """Return the id of the one report Ayesha should check next, or None.

    For each report that is not checked: score the road with it and without it.
    If the best part changes, that report is worth a phone call.
    """
    # MADE-UP ANSWER: the first report that is not checked. Replace it.
    return next((r["id"] for r in reports if not r["checked"]), None)
