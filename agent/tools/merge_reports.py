"""merge_reports. Owner: Saria. Normal Python, no AI."""
import re
from difflib import SequenceMatcher

from agent.tools.score_road import _time

NEAR_KM = 5
NEAR_MINUTES = 30

# The same colour in English, Roman Urdu and Urdu. Silver and grey are easy to mix up, so they are one colour.
COLOURS = {word: words[0] for words in (
    ("white", "safed", "safaid", "sufaid", "سفید"),
    ("black", "kala", "kali", "kaali", "siyah", "کالا", "کالی", "سیاہ"),
    ("red", "laal", "lal", "surkh", "لال", "سرخ"),
    ("blue", "neela", "neeli", "نیلا", "نیلی"),
    ("green", "hara", "hari", "sabz", "ہرا", "ہری", "سبز"),
    ("yellow", "peela", "peeli", "zard", "پیلا", "پیلی"),
    ("grey", "gray", "silver", "سلور"),
    ("brown", "bhura", "bhuri", "بھورا", "بھوری"),
) for word in words}
BRANDS = {"toyota", "honda", "suzuki", "kia", "hyundai", "daihatsu", "nissan", "mitsubishi", "changan", "mg"}
SAME_VEHICLE = {"motorcycle": "bike", "motorbike": "bike"}
# Words that do not say which car or which person it is.
ANY_CAR = set("a an the in of my his her their our car cars gaari gari vehicle jeep van suv pickup colour color rang ki ka mein گاڑی کار کی کا رنگ".split())
ANY_PERSON = set("""a an the and with of or my his her their our us he she they who is are was one two three four five six seven eight nine ten
    man men woman women boy boys girl girls child children kid kids baby person people adult adults family group others other
    friend friends brother brothers sister sisters mother father son sons daughter daughters wife husband uncle aunt cousin cousins parents driver
    muhammad mohammad mohammed khan bibi syed mr mrs miss
    aur or ek do teen char chaar paanch log dost bhai behan behen beta beti ammi abbu walid walida biwi shohar bacha bachay bache mera meri mere uska uski unke ke ki ka
    اور ایک دو تین چار پانچ لوگ دوست بھائی بہن بیٹا بیٹی والد والدہ بیوی شوہر بچہ بچے میرا میری میرے کے کی کا خان محمد""".split())


def merge_reports(first: dict, second: dict) -> bool:
    """Return True if two reports seem to be about the same people. Ayesha decides, not this function.

    At least two of these must match: the car, a name, and the place with the time.
    Never when both name a car and the cars are clearly different.
    """
    if first.get("id") is not None and first.get("id") == second.get("id"):
        return False  # a report is not a copy of itself
    car = _same_car(first.get("vehicle"), second.get("vehicle"))
    if car is False:
        return False
    return [car, _same_name(first.get("people"), second.get("people")), _same_place_and_time(first, second)].count(True) >= 2


def _same_car(first: str | None, second: str | None) -> bool | None:
    """True for the same car, False for clearly different cars, None when we cannot tell."""
    colour_1, brand_1, model_1 = _car(first)
    colour_2, brand_2, model_2 = _car(second)
    if (colour_1 and colour_2 and not colour_1 & colour_2) or (brand_1 and brand_2 and not brand_1 & brand_2):
        return False
    if model_1 and model_2:
        if _share_a_word(model_1, model_2):
            return True
        # Urdu and English letters cannot be compared, so then we cannot tell.
        return False if _is_urdu(model_1) == _is_urdu(model_2) else None
    return True if brand_1 & brand_2 and colour_1 & colour_2 else None


def _car(text: str | None) -> tuple[set, set, set]:
    words = {SAME_VEHICLE.get(w, w) for w in _words(text)} - ANY_CAR
    return {COLOURS[w] for w in words if w in COLOURS}, words & BRANDS, words - BRANDS - COLOURS.keys()


def _same_name(first: str | None, second: str | None) -> bool:
    return _share_a_word(_words(first) - ANY_PERSON, _words(second) - ANY_PERSON)


def _same_place_and_time(first: dict, second: dict) -> bool:
    if any(r.get("last_km") is None or not r.get("last_time") for r in (first, second)):
        return False  # not known is not a match
    minutes = abs((_time(first["last_time"]) - _time(second["last_time"])).total_seconds()) / 60
    return abs(float(first["last_km"]) - float(second["last_km"])) <= NEAR_KM and minutes <= NEAR_MINUTES


def _words(text: str | None) -> set[str]:
    """The words in lower case, without numbers."""
    return {w for w in re.findall(r"\w+", (text or "").lower()) if not any(c.isdigit() for c in w)}


def _is_urdu(words: set[str]) -> bool:
    return any("\u0600" <= c <= "\u06ff" for w in words for c in w)


def _share_a_word(first: set[str], second: set[str]) -> bool:
    """Allows small spelling differences in longer words, such as Hamza and Hamzah."""
    return any(a == b or (min(len(a), len(b)) >= 5 and SequenceMatcher(None, a, b).ratio() >= 0.8) for a in first for b in second)
