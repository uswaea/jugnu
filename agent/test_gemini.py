"""Checks for agent/gemini.py. They use Google's package with a small server on this computer: no real key, no internet."""
import json
import math
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

pytest.importorskip("google.genai")
from pydantic import BaseModel

from agent import gemini
from agent.gemini import GeminiUnavailable, ask_gemini


def problem(code, status, *details):
    return code, {"error": {"code": code, "message": status, "status": status, "details": list(details)}}


def answer(text="OK"):
    return 200, {"candidates": [{"content": {"role": "model", "parts": [{"text": text}]}, "finishReason": "STOP"}]}


def limit(quota="GenerateRequestsPerMinutePerProjectPerModel-FreeTier", delay="20s"):
    return problem(429, "RESOURCE_EXHAUSTED", {"@type": "type.googleapis.com/google.rpc.QuotaFailure", "violations": [{"quotaId": quota}]},
                   {"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": delay})


MINUTE, DAY = limit(), limit("GenerateRequestsPerDayPerProjectPerModel-FreeTier", "5s")
BAD_KEY = problem(400, "INVALID_ARGUMENT", {"@type": "type.googleapis.com/google.rpc.ErrorInfo", "reason": "API_KEY_INVALID"})


class Clock:
    """Time that only moves when the code waits, so the tests are fast."""
    now = 1000.0
    waits = []

    def time(self):
        return self.now

    def sleep(self, seconds):
        self.waits.append(round(seconds))
        self.now += seconds


@pytest.fixture
def google(monkeypatch):
    """google.replies: what each key answers. google.used: which keys were asked, in order."""

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            self.rfile.read(int(self.headers["Content-Length"]))
            key = self.headers["x-goog-api-key"]
            google.used.append(key)
            reply = google.replies[key]
            code, body = reply.pop(0) if isinstance(reply, list) else reply
            data = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *_):
            pass

    google = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    google.used, google.clock = [], Clock()
    google.clock.waits = []
    threading.Thread(target=google.serve_forever, args=(0.02,), daemon=True).start()
    for name in [n for n in gemini.os.environ if n.startswith(("GEMINI_API_KEY", "GOOGLE_"))]:
        monkeypatch.delenv(name)
    monkeypatch.setenv("GOOGLE_GEMINI_BASE_URL", f"http://127.0.0.1:{google.server_port}")
    for name, value in {"GEMINI_API_KEY": "one", "GEMINI_API_KEY_2": "two", "GEMINI_API_KEY_3": "three"}.items():
        monkeypatch.setenv(name, value)
    for name in ("_clients", "_rest_until", "_why"):
        monkeypatch.setattr(gemini, name, {})
    monkeypatch.setattr(gemini, "_last_good", [])
    monkeypatch.setattr(gemini, "time", google.clock)
    yield google
    google.shutdown()
    google.server_close()


def test_it_moves_to_the_next_key_at_once_and_stays_there(google):
    google.replies = {"one": MINUTE, "two": answer("hello")}
    assert ask_gemini("hi").text == "hello"
    assert ask_gemini("hi").text == "hello"
    assert google.used == ["one", "two", "two"] and google.clock.waits == []


def test_all_three_keys_are_used(google):
    google.replies = {"one": DAY, "two": MINUTE, "three": answer()}
    assert ask_gemini("hi").text == "OK"
    assert google.used == ["one", "two", "three"]


def test_when_every_key_is_at_its_limit_it_waits_for_the_first_one(google):
    google.replies = {"one": limit(delay="40s"), "two": [limit(delay="12.5s"), answer()], "three": limit(delay="30s")}
    assert ask_gemini("hi").text == "OK"
    assert google.used == ["one", "two", "three", "two"] and google.clock.waits == [12]


def test_a_daily_limit_on_every_key_says_so_without_showing_a_key(google):
    google.replies = {"one": DAY, "two": DAY, "three": DAY}
    with pytest.raises(GeminiUnavailable) as error:
        ask_gemini("hi")
    assert str(error.value).count("daily limit reached") == 3 and google.clock.waits == []
    assert not any(key in str(error.value) for key in ("one", "two", "three"))
    google.clock.now += gemini.DAY_LIMIT + 1  # later, it tries again
    google.replies["one"] = answer()
    assert ask_gemini("hi").text == "OK"


def test_it_never_waits_for_ever(google):
    google.replies = {key: limit(delay="0s") for key in ("one", "two", "three")}
    with pytest.raises(GeminiUnavailable):
        ask_gemini("hi", max_wait=5)
    assert sum(google.clock.waits) <= 6


def test_a_key_that_does_not_work_is_never_used_again(google):
    google.replies = {"one": BAD_KEY, "two": problem(403, "PERMISSION_DENIED"), "three": answer()}
    ask_gemini("hi")
    ask_gemini("hi")
    assert google.used == ["one", "two", "three", "three"] and gemini._rest_until["one"] == math.inf


def test_a_wrong_request_is_shown_and_does_not_use_up_the_other_keys(google):
    google.replies = {"one": problem(404, "NOT_FOUND")}
    with pytest.raises(gemini.errors.ClientError):
        ask_gemini("hi", model="no-such-model")
    assert google.used == ["one"] and gemini._rest_until == {}


def test_no_internet_and_no_key(google, monkeypatch):
    monkeypatch.setenv("GOOGLE_GEMINI_BASE_URL", "http://127.0.0.1:9")
    monkeypatch.setattr(gemini.types, "HttpRetryOptions", lambda **_: None)  # do not wait between tries
    with pytest.raises(GeminiUnavailable, match="internet"):
        ask_gemini("hi")
    for name in ("GEMINI_API_KEY", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3"):
        monkeypatch.setenv(name, " ")
    with pytest.raises(GeminiUnavailable, match="no Gemini key"):
        ask_gemini("hi")


def test_keys_are_in_order_without_empty_or_repeated_ones(google, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY_2", "")
    monkeypatch.setenv("GEMINI_API_KEY_10", "ten")
    monkeypatch.setenv("GEMINI_API_KEY_4", " one ")
    assert gemini._keys() == ["one", "three", "ten"]


def test_details_come_back_as_fields_and_unknown_stays_none(google):
    class Details(BaseModel):
        people_count: int | None
        last_time: str | None

    google.replies = {"one": MINUTE, "two": answer('{"people_count": 3, "last_time": null}')}
    details = ask_gemini("Hamza and 2 friends", response_mime_type="application/json", response_schema=Details).parsed
    assert details == Details(people_count=3, last_time=None)
