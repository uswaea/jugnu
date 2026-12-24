"""Gemini for everyone. It uses the keys in agent/.env and moves to the next key when one reaches its limit.

    from agent.gemini import GeminiUnavailable, ask_gemini

    ask_gemini("Say hello").text
    ask_gemini(message, system_instruction="...", response_mime_type="application/json", response_schema=MyModel).parsed

Any setting of Google's GenerateContentConfig works, such as tools=[...].
If no key can answer, it raises GeminiUnavailable. Catch it, so typing the details by hand still works.
To test your keys, from the main folder: python -m agent.gemini
"""
import logging
import math
import os
import re
import time
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import errors, types

load_dotenv(Path(__file__).with_name(".env"))

MODEL = "gemini-helium"  # stable, and it has a free tier
TIMEOUT = 60             # seconds for one request
MINUTE_LIMIT = 60        # seconds to rest a key when Google does not say how long
DAY_LIMIT = 60 * 60      # after a daily limit, try the key again every hour

log = logging.getLogger(__name__)
_clients: dict[str, genai.Client] = {}
_rest_until: dict[str, float] = {}  # when each key can be used again
_why: dict[str, str] = {}           # why each key is resting
_last_good: list[str] = []          # the key that worked last, so we stay on it


class GeminiUnavailable(Exception):
    """No key can answer now. The message says why, and never contains a key."""


def ask_gemini(contents, *, model: str = MODEL, max_wait: float = 60, **config) -> types.GenerateContentResponse:
    """Ask Gemini, and return Google's normal response: use .text, .parsed or .function_calls.

    max_wait: when every key is at its limit, wait up to this many seconds for the first one to be ready.
    """
    keys = _keys()
    if not keys:
        raise GeminiUnavailable("There is no Gemini key. Add GEMINI_API_KEY to agent/.env")

    give_up = time.time() + max_wait
    tried = set()
    while True:
        now = time.time()
        # The key that is ready first. When several are ready, the one that worked last, then the order in .env.
        key = min(keys, key=lambda k: (max(_rest_until.get(k, 0), now), k not in _last_good, keys.index(k)))
        ready = _rest_until.get(key, 0)
        if ready > give_up or (key in tried and now > give_up):
            raise GeminiUnavailable("No Gemini key can answer now. " + " ".join(f"Key {i}: {_why.get(k, 'not tried')}." for i, k in enumerate(keys, 1)))
        if ready > now:
            log.warning("Every Gemini key is resting. Waiting %d seconds.", math.ceil(ready - now))
            time.sleep(ready - now)

        tried.add(key)
        try:
            response = _client(key).models.generate_content(model=model, contents=contents, config=types.GenerateContentConfig(**config))
        except errors.APIError as error:
            if error.code == 408 or error.code >= 500:
                raise GeminiUnavailable(f"Gemini has a problem now ({error.code}). Try again soon.") from error
            rest = _rest(error)
            if rest is None:
                raise  # the request itself is wrong, so another key would not help
            seconds, _why[key] = rest
            _rest_until[key] = time.time() + seconds
            log.warning("Gemini key %d: %s.", keys.index(key) + 1, _why[key])
            continue
        except Exception as error:
            if type(error).__module__.startswith("httpx"):  # the network, not our code
                raise GeminiUnavailable("Gemini could not be reached. Check the internet connection.") from error
            raise
        _last_good[:] = [key]
        return response


def _keys() -> list[str]:
    """GEMINI_API_KEY, GEMINI_API_KEY_2, GEMINI_API_KEY_3 and so on. Empty and repeated ones are left out."""
    found = []
    for name, value in os.environ.items():
        match = re.fullmatch(r"GEMINI_API_KEY(?:_(\d+))?", name)
        if match and value.strip():
            found.append((int(match[1] or 1), value.strip()))
    return list(dict.fromkeys(value for _, value in sorted(found)))


def _client(key: str) -> genai.Client:
    if key not in _clients:
        # Google's package tries short problems again by itself. Limits (429) are left out, so we change key at once.
        again = types.HttpRetryOptions(attempts=3, http_status_codes=[408, 500, 502, 503, 504])
        _clients[key] = genai.Client(api_key=key, http_options=types.HttpOptions(timeout=TIMEOUT * 1000, retry_options=again))
    return _clients[key]


def _rest(error: errors.APIError) -> tuple[float, str] | None:
    """How long this key must rest and why, or None when the key is not the problem."""
    details = str(error.details)
    if error.code == 429:
        if "PerDay" in details:
            return DAY_LIMIT, "daily limit reached"
        wait = re.search(r"'retryDelay': '([\d.]+)s'", details)
        return max(1.0, float(wait[1])) if wait else MINUTE_LIMIT, "limit reached"
    if error.code in (401, 402, 403) or "API_KEY_INVALID" in details:
        return math.inf, f"does not work ({error.message})"
    return None


def _test_keys() -> None:
    keys = _keys()
    print(f"{len(keys)} keys found in agent/.env. Model: {MODEL}")
    for i, key in enumerate(keys, 1):
        try:
            _client(key).models.generate_content(model=MODEL, contents="Reply with OK")
            print(f"Key {i}: works")
        except errors.APIError as error:
            print(f"Key {i}: {(_rest(error) or (0, error.message))[1]}")
        except Exception as error:
            print(f"Key {i}: could not be tested ({type(error).__name__}). Check the internet connection.")


if __name__ == "__main__":
    _test_keys()
