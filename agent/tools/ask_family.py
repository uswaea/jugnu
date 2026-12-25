"""ask_family. Owner: Khadija."""
import re

# The agent knows it already asked by comparing the exact text, so the wording must stay the same for one report.
# Gemini reads the question together with the answer. Never put an example time or a place name in it,
# or Gemini could think the family said it.
QUESTIONS = {
    "english": {
        "time": "When did you last speak to them?",
        "place": "Where were they when you last spoke to them? Please also name a bigger place near there.",
    },
    "roman urdu": {
        "time": "Aap ki un se aakhri baar baat kis din aur kis waqt hui thi?",
        "place": "Jab aakhri baar baat hui to woh kahan thay? Qareeb ki kisi bari jagah ka naam bhi likh dein.",
    },
    "urdu": {
        "time": "آپ کی ان سے آخری بار بات کس دن اور کس وقت ہوئی تھی؟",
        "place": "جب آخری بار بات ہوئی تو وہ کہاں تھے؟ قریب کی کسی بڑی جگہ کا نام بھی لکھ دیں۔",
    },
}

# Small words that show which language is written in English letters. English is the choice when neither wins.
# Left out: words in both ("the", "he", "to", "is"), and English words people use in Roman Urdu ("car", "family", "phone").
ROMAN_URDU = set("""
    mera meri mere hamara hamari hamare humara humari humare unka unki unke uska uski uske
    bhai bhayya behan behen abbu ammi walid walida beta beti dost chacha mamu khala
    woh wo yeh ye hum aap koi kuch sab hai hain tha thi thay hua hui huay
    raha rahi rahe gaya gayi gaye gai nikla nikli nikle aa aya ayi aaye
    ka ki ke kay ko se mein mai tak sath saath aur lekin phir nahi nahin
    kab kahan kahin baat subah dopahar dopehar shaam sham raat baje bajay kal aaj abhi aakhri akhri
    lapata madad karein karo pata gari gaari wapas taraf
""".split())
ENGLISH = set("""
    my our his her their i we she they it you was were has have had been be not did
    and with from at on of for when who near going went left
""".split())


def ask_family(report: dict) -> str | None:
    """Return one short question if the time or place is missing, or None if nothing is missing.

    The question is in the language of the family's message: Urdu, Roman Urdu or English.
    """
    if not report.get("last_time"):
        missing = "time"
    elif report.get("last_km") is None:  # 0 is a real answer: it means Naran
        missing = "place"
    else:
        return None
    return QUESTIONS[language(report.get("message"))][missing]


# The family's chat (src/public/familyText.js) writes this when they pressed "I do not know".
NOT_KNOWN = r"^(?:{}):\s*(?:unknown|معلوم نہیں)\s*$"
SAID_NOT_KNOWN = {
    "time": re.compile(NOT_KNOWN.format("last contact|آخری رابطہ"), re.I | re.M),
    "place": re.compile(NOT_KNOWN.format("place|جگہ"), re.I | re.M),
}


def family_does_not_know(report: dict) -> bool:
    """True if the family already said that they do not know the missing detail. Do not ask them again: call them."""
    missing = "time" if not report.get("last_time") else "place"
    return bool(SAID_NOT_KNOWN[missing].search(report.get("message") or ""))


def language(message: str | None) -> str:
    """"urdu", "roman urdu" or "english". When it is not clear, English."""
    words = re.findall(r"[^\W\d_]+", (message or "").lower())
    urdu_letters = sum("\u0600" <= word[0] <= "\u06ff" for word in words)
    if urdu_letters > len(words) / 2:
        return "urdu"
    roman, english = (sum(word in known for word in words) for known in (ROMAN_URDU, ENGLISH))
    return "roman urdu" if roman > english else "english"
