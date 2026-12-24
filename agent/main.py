"""The agent. Owner: Laiba.

    python -m agent.main             the real one, connected to Supabase
    python -m agent.main --try       you type the messages and make the choices, no Supabase needed
    python -m agent.main --pretend   a fixed script plays the whole story, no Supabase or Gemini needed

Every 2 seconds it looks at what has changed, chooses the next tool, uses it, and looks again.
When only a person can do the next thing (approve, add a video, check a count), it pauses.
It never approves a search, confirms a report or checks its own count. Only Ayesha does.
"""
import argparse
import sys
import time
from pathlib import Path
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from agent.tools.ask_family import ask_family
from agent.tools.check_report import check_report
from agent.tools.check_video import check_video
from agent.tools.propose_search import propose_search
from agent.tools.read_message import read_message
from agent.tools.score_road import score_road

DETAILS = ("people", "people_count", "vehicle", "last_place", "last_km", "last_time", "direction")
MAX_STEPS = 30      # then stop and ask Ayesha
MAX_TRIES = 3       # for a tool that fails, such as when the internet is down
RETRY_SECONDS = 30
LOOK_EVERY = 2
CLIPS = Path(__file__).resolve().parents[1] / "public" / "videos"


class State(TypedDict, total=False):
    world: dict   # everything in the database right now
    tool: str     # the tool chosen for it, or "wait"
    target: dict  # the row that tool should work on


def is_open(report):
    return report["state"] in ("open", "seen")


def is_empty(report):
    return all(report.get(d) is None for d in DETAILS)


def is_merged(report):
    """same_as is only a suggestion until Ayesha confirms it. Until then these people still count as missing."""
    return bool(report.get("same_as")) and report["checked"]


def reports_to_score(world):
    """Reports that the road score can use: still missing, not merged into another, with a time and place."""
    return [r for r in world["reports"]
            if is_open(r) and not is_merged(r) and r.get("last_time") and r.get("last_km") is not None]


def everyone_found(world):
    real = [r for r in world["reports"] if not is_merged(r) and (r.get("message") or not is_empty(r))]
    return bool(real) and not any(is_open(r) for r in real)


def ayeshas_choices(world):
    """Everything only Ayesha changes. If this is different, she has answered."""
    return ([(r["id"], r["state"], r["checked"]) for r in world["reports"]],
            [(s["id"], s["state"], s["part_number"], s["checked_count"], s["video_path"]) for s in world["searches"]])


class Agent:
    def __init__(self, store, now=time.monotonic, reader=None):
        self.store, self.now = store, now
        self.reader = reader   # used instead of Gemini by --pretend
        self.done = set()      # messages and answers already read
        self.failed = {}       # what failed -> (how many times, when to try again)
        self.steps = 0
        self.paused_at = None  # Ayesha's choices when the agent ran out of steps
        self.graph = self.build()

    def build(self):
        tools = {"read_message": self.read, "read_answer": self.read, "ask_family": self.ask,
                 "check_report": self.flag, "score_road": self.score, "check_video": self.count,
                 "propose_search": self.propose, "ask_ayesha": self.ask_ayesha, "stop": self.stop}
        graph = StateGraph(State)
        graph.add_node("look", self.look)
        graph.add_edge(START, "look")
        for name, tool in tools.items():
            graph.add_node(name, self.using(name, tool))
            graph.add_edge(name, "look")
        graph.add_conditional_edges("look", lambda state: state["tool"], {**{t: t for t in tools}, "wait": END})
        return graph.compile()

    def run_once(self):
        """Use tools until there is nothing left to do without a person."""
        self.graph.invoke({}, {"recursion_limit": 4 * MAX_STEPS})

    # LOOK AND CHOOSE

    def look(self, state):
        world = self.store.load()
        if self.paused_at is not None:
            if ayeshas_choices(world) == self.paused_at:
                return {"world": world, "tool": "wait", "target": {}}
            self.paused_at, self.steps = None, 0
        tool, target = self.choose(world)
        if self.steps >= MAX_STEPS and tool not in ("wait", "stop"):
            tool, target = "ask_ayesha", {}
        return {"world": world, "tool": tool, "target": target}

    def choose(self, world):
        """The first job on this list that needs doing. The order matters."""
        if everyone_found(world):
            return ("wait" if world["last_tool"] == "stop" else "stop"), {}

        for choice in self.jobs(world):
            tries, again_at = self.failed.get(self.key(*choice), (0, 0))
            if tries < MAX_TRIES and self.now() >= again_at:
                return choice
        return "wait", {}

    def jobs(self, world):
        # The agent leaves a confirmed report alone, and the database would refuse the change too
        reports = [r for r in world["reports"] if is_open(r) and not r["checked"]]

        # 1. Read new messages
        for r in reports:
            if r["message"] and is_empty(r) and ("message", r["id"]) not in self.done:
                yield "read_message", {"report": r, "text": r["message"], "mark": ("message", r["id"])}

        # 2. Something is missing: read the answer, or ask, or suggest a phone call
        for r in reports:
            if not r["message"] or (is_empty(r) and ("message", r["id"]) not in self.done):
                continue
            question = ask_family(r)
            if not question:
                continue
            asked = [q for q in world["questions"] if q["report_id"] == r["id"]]
            unread = [q for q in asked if q["answer"] and ("answer", q["id"]) not in self.done]
            if unread:
                q = unread[0]
                text = f"{r['message']}\n{q['question']}\n{q['answer']}"
                yield "read_answer", {"report": r, "text": text, "mark": ("answer", q["id"])}
            elif any(not q["answer"] for q in asked):
                continue  # waiting for the family
            elif all(q["question"] != question for q in asked):
                yield "ask_family", {"report": r, "question": question}
            elif not r["needs_check"]:
                yield "check_report", {"report": r, "why": "The family's answer did not give the missing detail."}

        # 3. Count the people in a new video
        for s in world["searches"]:
            if s["state"] == "approved" and s["video_path"] and s["ai_count"] is None:
                yield "check_video", {"search": s}

        # 4. Score the road again if anything Ayesha confirmed has changed it
        started, usable, searches = world["incident"]["started_at"], reports_to_score(world), world["searches"]
        confirmed = [r for r in usable if r["checked"]]
        finished = [s for s in searches if s["state"] == "done" and s["checked_count"] is not None]
        scores = [float(p["score"]) for p in world["road_parts"]]
        if confirmed:
            new = [round(float(x), 2) for x in score_road(confirmed, finished, started)]
        else:
            new = [20.0] * 5  # nothing is confirmed, so every part is equal
        if any(abs(a - b) > 0.01 for a, b in zip(new, scores)):
            yield "score_road", {"scores": new}
            return  # never choose a road part from old scores

        # 5. Ask Ayesha to call a family, if their report would change where to search
        if any(not r["checked"] for r in usable):
            chosen = check_report(usable, finished, started)
            for r in usable:
                if r["id"] == chosen and not r["needs_check"] and not r["checked"]:
                    yield "check_report", {"report": r, "why": "This report could change where to search."}

        # 6. Suggest the next part, one at a time
        seen = sum(s["checked_count"] for s in finished)
        reported = sum(r["people_count"] or 1 for r in world["reports"] if r["checked"] and not is_merged(r))
        waiting = [s for s in searches if s["state"] in ("suggested", "approved")]
        if confirmed and not waiting and seen < reported:
            yield "propose_search", {"scores": scores}
        for s in waiting:
            best = propose_search(scores)
            # The reason names the agent's own part. If they differ, Ayesha chose another part, so leave it
            is_mine = (s["reason"] or "").startswith(f"Part {s['part_number']} ")
            if confirmed and s["state"] == "suggested" and is_mine and s["part_number"] != best["part_number"]:
                yield "propose_search", {"scores": scores, "search": s}

    # USE A TOOL

    @staticmethod
    def key(tool, target):
        row = target.get("report") or target.get("search") or {}
        return tool, row.get("id"), row.get("video_path"), target.get("mark"), tuple(target.get("scores", ()))

    def using(self, name, tool):
        def node(state):
            key = self.key(name, state["target"])
            self.steps += 1
            try:
                summary = tool(state["target"])
                self.failed.pop(key, None)
            except Exception as problem:  # one bad video or message must not stop the agent
                tries = self.failed.get(key, (0, 0))[0] + 1
                self.failed[key] = (tries, self.now() + RETRY_SECONDS)
                print(f"   {name} failed ({tries} of {MAX_TRIES}): {type(problem).__name__}: {problem}")
                if tries < MAX_TRIES:
                    return {}
                summary = {"check_video": "Could not check this video. Please count the people yourself.",
                           "read_message": "Could not read a message. Please read it yourself.",
                           "read_answer": "Could not read an answer. Please read it yourself.",
                           }.get(name, "This step did not work. Please check it yourself.")
            print(f"   {name}: {summary}")
            self.store.add_step("read_message" if name == "read_answer" else name, summary)
            return {}
        return node

    def read(self, target):
        report = target["report"]
        found = (self.reader or read_message)(target["text"], self.store.started_at)
        # Fill in only what is empty, so the agent never changes what Ayesha typed
        new = {d: found[d] for d in DETAILS if found.get(d) not in (None, "") and report.get(d) is None}
        if new.get("people_count") == 0:
            del new["people_count"]  # 0 would mean nobody is missing
        if new:
            self.store.update("reports", report["id"], new)
        self.done.add(target["mark"])
        full = {**report, **new}
        missing = [name for d, name in (("last_time", "time"), ("last_km", "place")) if full.get(d) is None]
        text = f"Read a report: {full.get('people') or 'people not named'}, {full.get('vehicle') or 'no car named'}."
        return text + (f" The {' and '.join(missing)} is missing." if missing else "")

    def ask(self, target):
        self.store.add("questions", {"report_id": target["report"]["id"], "question": target["question"]})
        return f"Asked: {target['question']}"

    def flag(self, target):
        self.store.update("reports", target["report"]["id"], {"needs_check": True})
        return f"Please call this family. {target['why']}"

    def score(self, target):
        scores = target["scores"]
        self.store.save_scores(scores)
        if max(scores) - min(scores) < 0.01:
            return "Every part is equally likely."
        best = scores.index(max(scores))
        return f"Part {best + 1} is the most likely, at {round(scores[best])}%."

    def count(self, target):
        search = target["search"]
        people = check_video(self.store.video_file(search["video_path"]), search["view"])
        self.store.update("searches", search["id"], {"ai_count": people})
        return f"Saw {people} {'person' if people == 1 else 'people'} in part {search['part_number']}. Please check the count."

    def propose(self, target):
        search = propose_search(target["scores"])
        if "search" in target:  # the scores changed before Ayesha approved, and only one suggestion can wait
            self.store.update("searches", target["search"]["id"], search)
            return f"Changed the suggestion to part {search['part_number']}. Waiting for approval."
        self.store.add("searches", {**search, "state": "suggested", "incident_id": self.store.incident_id})
        return f"Suggested part {search['part_number']}. Waiting for approval."

    def ask_ayesha(self, target):
        self.paused_at = ayeshas_choices(self.store.load())
        return f"I have used {MAX_STEPS} steps. Please check the plan. I will go on after your next choice."

    def stop(self, target):
        return "Everyone reported missing has been found or is safe. I have stopped searching."


class SupabaseStore:
    """The real data. agent/pretend.py has a made-up version with the same functions."""

    def __init__(self):
        from agent.db import connect

        self.db = connect()
        active = (self.db.table("incidents").select("*").eq("state", "active")
                  .order("started_at", desc=True).limit(1).execute().data)
        if not active:
            raise SystemExit("There is no active incident in Supabase. Run supabase/2_example.sql first.")
        self.incident = active[0]
        self.incident_id, self.started_at = self.incident["id"], self.incident["started_at"]

    def rows(self, table, order="created_at"):
        return self.db.table(table).select("*").eq("incident_id", self.incident_id).order(order).execute().data

    def load(self):
        reports = self.rows("reports")
        ids = [r["id"] for r in reports]
        questions = (self.db.table("questions").select("*").in_("report_id", ids).order("created_at").execute().data
                     if ids else [])
        last = (self.db.table("agent_steps").select("tool").eq("incident_id", self.incident_id)
                .order("created_at", desc=True).limit(1).execute().data)
        return {"incident": self.incident, "road_parts": self.rows("road_parts", "number"), "reports": reports,
                "questions": questions, "searches": self.rows("searches"), "last_tool": last[0]["tool"] if last else None}

    def add(self, table, row):
        self.db.table(table).insert(row).execute()

    def update(self, table, row_id, changes):
        self.db.table(table).update(changes).eq("id", row_id).execute()

    def save_scores(self, scores):
        # The database only takes all 5 at once, so the dashboard never shows half of a change
        self.db.rpc("save_scores", {"incident": self.incident_id, "scores": scores}).execute()

    def add_step(self, tool, summary):
        self.add("agent_steps", {"incident_id": self.incident_id, "tool": tool, "summary": summary})

    def video_file(self, path):
        """Where the video is on this laptop. The demo clips are in public/videos. Others are downloaded."""
        import tempfile

        clip = CLIPS / Path(path).name
        if clip.is_file():
            return str(clip)
        folder = Path(tempfile.gettempdir()) / "jugnu-videos"
        folder.mkdir(exist_ok=True)
        file = folder / path.replace("/", "_").replace("\\", "_")
        file.write_bytes(self.db.storage.from_("videos").download(path))
        return str(file)


def main():
    sys.stdout.reconfigure(encoding="utf-8")  # so Windows can also save Urdu questions to a file
    options = argparse.ArgumentParser()
    options.add_argument("--try", action="store_true", dest="by_hand", help="type the messages yourself")
    options.add_argument("--pretend", action="store_true", help="watch a fixed script")
    chosen = options.parse_args()
    if chosen.by_hand or chosen.pretend:
        from agent.pretend import saved_answers, tell_the_story, you_do_the_next_thing

        if chosen.by_hand:
            tell_the_story(next_thing=you_do_the_next_thing)
        else:
            tell_the_story(reader=saved_answers)
        return

    agent = Agent(SupabaseStore())
    print(f"Watching {agent.store.incident['name']}. Press Ctrl+C to stop.")
    while True:
        try:
            agent.run_once()
        except KeyboardInterrupt:
            raise
        except Exception as problem:  # such as no internet for a moment
            print(f"   Trying again: {type(problem).__name__}: {problem}")
        time.sleep(LOOK_EVERY)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nStopped.")
