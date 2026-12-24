"""read_message. Owner: Khadija."""


def read_message(message: str, started_at: str) -> dict:
    """Read a family's message in Urdu, Roman Urdu or English.

    started_at: when the flood started. Use its date when the family gives only a time.
    Anything the message does not say must be None. Never guess.
    """
    # MADE-UP ANSWER. Replace it with a Gemini call that returns these same keys.
    return {
        "people": "Hamza and 2 friends",
        "people_count": 3,
        "vehicle": "White Corolla",
        "last_place": "Naran",
        "last_km": 0,          # km from Naran, 0 to 70
        "last_time": None,     # such as "2026-08-10T14:10:00+05:00"
        "direction": "Babusar",
    }
