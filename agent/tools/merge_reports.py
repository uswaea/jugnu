"""merge_reports. Owner: Saria."""


def merge_reports(first: dict, second: dict) -> bool:
    """Return True if two reports seem to be about the same people. Ayesha decides, not this function."""
    # MADE-UP ANSWER: same car. Replace it with a better check of the car, names, place and time.
    car = (first.get("vehicle") or "").lower()
    return bool(car) and car == (second.get("vehicle") or "").lower()
