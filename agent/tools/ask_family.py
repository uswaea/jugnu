"""ask_family. Owner: Khadija."""


def ask_family(report: dict) -> str | None:
    """Return one short question if the time or place is missing, or None if nothing is missing."""
    # SIMPLE VERSION. It works. Improve the wording or add Urdu if there is time.
    if not report.get("last_time"):
        return "When did you last speak to them?"
    if report.get("last_km") is None:
        return "Where were they when you last spoke to them?"
    return None
