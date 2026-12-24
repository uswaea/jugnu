"""Runs the agent without Supabase, for building and testing. Owner: Laiba.

    python -m agent.main --try       you type the family's messages and make Ayesha's choices
    python -m agent.main --pretend   a fixed script plays both, to check quickly that everything still works.
                                     It uses saved answers, so it needs no internet and no Gemini questions
"""
from datetime import datetime
from pathlib import Path

from agent.main import Agent

VIDEOS = Path(__file__).resolve().parents[1] / "public" / "videos"
MESSAGE = "My brother Hamza left Naran in a white Corolla with two friends. They were going to Chilas."
NEW_ROWS = {
    "reports": {"message": None, "people": None, "people_count": None, "vehicle": None, "last_place": None,
                "last_km": None, "last_time": None, "direction": None, "state": "open", "same_as": None,
                "checked": False, "needs_check": False},
    "questions": {"answer": None},
    "searches": {"reason": None, "state": "suggested", "view": "thermal", "video_path": None, "ai_count": None,
                 "checked_count": None},
    "agent_steps": {},
}


# What supabase/1_tables.sql lets the agent change. Only a person can do the rest.
AGENT_CAN_CHANGE = {
    "reports": {"people", "people_count", "vehicle", "last_place", "last_km", "last_time", "direction", "same_as",
                "needs_check"},
    "searches": {"part_number", "reason", "view", "ai_count"},
}


class PretendStore:
    """Keeps the tables in memory. It has the same functions as SupabaseStore in main.py, and refuses the same things."""

    incident_id, started_at = "incident-1", "2026-08-10T16:00:00+05:00"

    def __init__(self):
        self.tables = {name: [] for name in NEW_ROWS}
        self.scores = [20.0] * 5

    def load(self):
        copy = {name: [dict(row) for row in rows] for name, rows in self.tables.items()}
        steps = copy.pop("agent_steps")
        return {**copy, "incident": {"id": self.incident_id, "started_at": self.started_at},
                "road_parts": [{"number": n, "score": s} for n, s in enumerate(self.scores, 1)],
                "last_tool": steps[-1]["tool"] if steps else None}

    def add(self, table, row):
        rows = self.tables[table]
        rows.append({"id": f"{table}-{len(rows) + 1}", **NEW_ROWS[table], **row})

    def update(self, table, row_id, changes):
        row = next(row for row in self.tables[table] if row["id"] == row_id)
        if not_allowed := changes.keys() - AGENT_CAN_CHANGE.get(table, set()):
            raise PermissionError(f"permission denied: the agent cannot change {not_allowed} in {table}")
        if table == "reports" and row["checked"] and changes.keys() - {"needs_check"}:
            raise PermissionError("A person confirmed this report, so only a person can change it.")
        row.update(changes)

    def save_scores(self, scores):
        if len(scores) != 5 or abs(sum(scores) - 100) > 0.5 or min(scores) <= 0:
            raise ValueError("Give 5 scores that add up to 100, and none can be 0.")
        self.scores = list(scores)

    def add_step(self, tool, summary):
        self.add("agent_steps", {"tool": tool, "summary": summary})

    def video_file(self, path):
        return str(VIDEOS / path)


def saved_answers(text, started_at):
    """What Gemini understands from the script below. Only for --pretend."""
    return {"people": "Hamza and 2 friends", "people_count": 3, "vehicle": "White Corolla", "last_place": "Naran",
            "last_km": 0, "last_time": "2026-08-10T14:10:00+05:00" if "2:10" in text else None, "direction": "Babusar"}


def people_do_the_next_thing(store):
    """Play Sana and Ayesha: do the one thing the agent is waiting for. Returns None when the story is over."""
    report = store.tables["reports"][0]
    search = store.tables["searches"][-1] if store.tables["searches"] else None
    question = next((q for q in store.tables["questions"] if not q["answer"]), None)

    if report["state"] == "found":
        return None
    if not report["message"]:
        report["message"] = MESSAGE
        return f"Sana writes: {MESSAGE}"
    if question:
        question["answer"] = "Around 2:10 in the afternoon, near Naran"
        return f"Sana answers: {question['answer']}"
    if report["needs_check"] and not report["checked"]:
        report["last_time"] = report["last_time"] or "2026-08-10T14:10:00+05:00"
        report["last_km"] = report["last_km"] or 0
        report["checked"] = True
        return "Ayesha calls Sana, fills in what is missing, and presses Confirmed"
    if search and search["state"] == "suggested":
        search["state"] = "approved"
        return f"Ayesha approves a search of part {search['part_number']}"
    if search and search["state"] == "approved" and not search["video_path"]:
        first = len(store.tables["searches"]) == 1
        search["video_path"] = "empty-thermal.mp4" if first else "three-people-thermal.mp4"
        return f"Ayesha adds the drone video {search['video_path']}"
    if search and search["state"] == "approved" and search["ai_count"] is not None:
        search.update(checked_count=search["ai_count"], state="done")
        return f"Ayesha checks the count: {search['checked_count']}"
    if search and search["checked_count"]:
        report["state"] = "found"
        return "Ayesha presses Found"
    return None


def until_valid(ask, prompt, read):
    """Ask again until the answer can be used."""
    while True:
        try:
            return read(ask(prompt).strip())
        except ValueError as problem:
            print(f"   Please try again: {problem}")


def a_message(text):
    if not text:
        raise ValueError("write something")
    return text


def a_time(text):
    clock = datetime.strptime(text, "%H:%M")
    return datetime.fromisoformat(PretendStore.started_at).replace(hour=clock.hour, minute=clock.minute).isoformat()


def a_number(low, high, default=None, kind=int):
    def read(text):
        number = default if not text and default is not None else kind(text)
        if not low <= number <= high:
            raise ValueError(f"use a number from {low} to {high}")
        return number
    return read


def a_video(text):
    if not text or not (VIDEOS / text).is_file():
        raise ValueError(f"no video called {text!r}")
    return text


def you_do_the_next_thing(store, ask=input):
    """You play the family and Ayesha. Nothing here is made up. Returns None when there is nothing left to do."""
    report = store.tables["reports"][0]
    search = store.tables["searches"][-1] if store.tables["searches"] else None
    question = next((q for q in store.tables["questions"] if not q["answer"]), None)

    if report["state"] == "found":
        return None
    if not report["message"]:
        report["message"] = until_valid(ask, "\nFAMILY, write your message: ", a_message)
        return "Message sent"
    if question:
        question["answer"] = until_valid(ask, f"\nFAMILY, {question['question']} ", a_message)
        return "Answer sent"
    if not report["checked"]:
        print("\nAYESHA, this is what the agent understood:")
        for name in ("people", "people_count", "vehicle", "last_place", "last_km", "last_time", "direction"):
            print(f"   {name}: {'not known' if report[name] is None else report[name]}")
        if report["last_time"] is None:
            report["last_time"] = until_valid(ask, "When were they last heard from? Such as 14:10: ", a_time)
        if report["last_km"] is None:
            report["last_km"] = until_valid(ask, "How many km from Naran, 0 to 70? ", a_number(0, 70, kind=float))
        if ask("Is this right? Type y to confirm: ").strip().lower() != "y":
            return None
        report["checked"] = True
        return "Confirmed"
    if search and search["state"] == "suggested":
        search["part_number"] = until_valid(
            ask, f"\nAYESHA, press Enter to approve part {search['part_number']}, or type another part (1 to 5): ",
            a_number(1, 5, search["part_number"]))
        search["state"] = "approved"
        return f"Approved part {search['part_number']}"
    if search and search["state"] == "approved":
        if search["ai_count"] is None and not search["video_path"]:
            print("\nVideos you can use:", ", ".join(sorted(v.name for v in VIDEOS.glob("*.mp4"))) or "none yet")
            search["video_path"] = until_valid(ask, "AYESHA, which video? ", a_video)
            return "Video added"
        count = until_valid(ask, "\nAYESHA, how many people do you see? Enter keeps the agent's count: ",
                            a_number(0, 1000, search["ai_count"]))
        search.update(checked_count=count, state="done")
        return f"Count checked: {count}"
    if ask("\nAYESHA, are they found? Type y: ").strip().lower() == "y":
        report["state"] = "found"
        return "Found"
    return None


def tell_the_story(store=None, next_thing=people_do_the_next_thing, reader=None):
    store = store or PretendStore()
    store.add("reports", {"phone": "0300 0000000"})
    agent = Agent(store, reader=reader)
    agent.run_once()
    while said := next_thing(store):
        print(said)
        agent.run_once()
        print("   road:", [round(s) for s in store.scores])
    return store
