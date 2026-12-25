"""The agent. Owner: Laiba.

    python -m agent.main             the real one, connected to Supabase
    python -m agent.main --try       you type the messages and make the choices, no Supabase needed
    python -m agent.main --pretend   a fixed script plays the whole story, no Supabase or Gemini needed

Every 2 seconds it looks at what has changed, chooses the next tool, uses it, and looks again:
    look    read everything from the database
    jobs    Python lists what is allowed now, best first by our fixed rules
    choose  with 2 or more different things to do, Gemini picks one and says why (agent/choose_tool.py).
            If Gemini cannot answer, the first one on the list is done
    use     run the tool, save the result and write down the step
When only a person can do the next thing (approve, add a video, check a count), it pauses.
Every active incident (the code calls it a flood) has its own agent (Watch), with its own road from the control room (agent/road.py).
It never approves a search, confirms a report or checks its own count. Only Ayesha does.
"""
import argparse
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from agent.choose_tool import Option, choose_tool, describe
from agent.road import on_this_road, places_of, towards
from agent.tools.ask_family import ask_family, family_does_not_know
from agent.tools.check_report import check_report
from agent.tools.check_video import OnlyThermal, TooDark, check_video
from agent.tools.merge_reports import merge_reports
from agent.tools.propose_search import search_choices, why_there
from agent.tools.read_message import PAKISTAN, read_message
from agent.tools.score_road import _time, score_road

DETAILS = ("people", "people_count", "vehicle", "last_place", "last_km", "last_time", "direction")
MAX_STEPS = 30      # then stop and ask Ayesha
MAX_TRIES = 3       # for a tool that fails, such as when the internet is down
RETRY_SECONDS = 30
READ_AGAIN = 5 * 60     # after 3 tries, keep trying a message this often. A family's message is never given up
RULES_FOR = 60          # when Gemini cannot choose, follow the fixed rules this many seconds before asking it again
ANSWER_MINUTES = 5      # a family that has not answered for this long needs a phone call
RESCUE_MINUTES = 30     # enough people were seen: wait this long for Ayesha to say who they are
LOOK_EVERY = 2
CLIPS = Path(__file__).resolve().parents[1] / "public" / "videos"


class State(TypedDict, total=False):
    world: dict   # everything in the database right now
    tool: str     # the tool chosen for it, or "wait"
    target: dict  # the row that tool should work on
    why: str      # Gemini's reason, or empty when there was nothing to choose


def is_open(report):
    return report["state"] in ("open", "seen")


def is_empty(report):
    return all(report.get(d) is None for d in DETAILS)


def is_merged(report):
    """same_as is only a suggestion until Ayesha confirms it. Until then these people still count as missing."""
    return bool(report.get("same_as")) and report["checked"]


def reports_to_score(world):
    """Reports that the road score can use: still missing, with a time and place. score_road counts merged ones once."""
    places = places_of(world["incident"])
    return [{**r, "direction": towards(r.get("direction"), places)} for r in world["reports"]
            if is_open(r) and r.get("last_time") and r.get("last_km") is not None]


def still_missing(world):
    """Confirmed groups that nobody has marked as found or safe. A merged copy counts only if its main report is not confirmed."""
    main_report = {r["id"]: r for r in world["reports"]}
    return [r for r in world["reports"] if is_open(r) and r["checked"]
            and not (is_merged(r) and main_report.get(r["same_as"], {}).get("checked"))]


def size(reports):
    return sum(r["people_count"] or 1 for r in reports)


def everyone_found(world):
    real = [r for r in world["reports"] if not is_merged(r) and (r.get("message") or not is_empty(r))]
    return bool(real) and not any(is_open(r) for r in real)


def what_people_did(world):
    """Everything that only a family or Ayesha changes. If this is different, a person has done something."""
    return ([(r["id"], r["state"], r["checked"], bool(r["message"])) for r in world["reports"]],
            [q["id"] for q in world["questions"] if q["answer"]],
            [(s["id"], s["state"], s["checked_count"], s["video_path"]) for s in world["searches"] if s["state"] != "suggested"])


def said(world, text):
    """The step where the agent already said this, or None. Its steps are its memory, also after a restart."""
    return next((s for s in reversed(world["steps"]) if s["summary"].startswith(text)), None)


def with_names(why, world):
    """Gemini knows a report only by its number. Ayesha sees names, so put them back."""
    def name(match):
        i = int(match[1]) - 1
        return (world["reports"][i]["people"] if i in range(len(world["reports"])) else None) or "this family"
    return re.sub(r"\breport (\d+)\b", name, why, flags=re.I)


def clock_time(text):
    return _time(text).astimezone(PAKISTAN).strftime("%I:%M %p").lstrip("0").lower() if text else "not known"


class Agent:
    def __init__(self, store, now=time.monotonic, reader=None, chooser=None, clock=lambda: datetime.now(timezone.utc)):
        self.store, self.now, self.clock = store, now, clock
        self.reader = reader    # used instead of Gemini by --pretend
        self.chooser = chooser  # Gemini. Without it, the fixed rules choose
        self.rules_until = 0    # Gemini could not choose, so follow the rules until then
        self.done = set()       # messages and answers already read, and videos a person must count
        self.dark = set()       # searches whose video was too dark to trust
        self.failed = {}        # what failed -> (how many times, when to try again)
        self.told = set()       # what failed 3 times, and Ayesha knows
        self.steps = 0          # steps since a person last did something
        self.people_did = None
        self.paused = False
        self.graph = self.build()

    def build(self):
        tools = {"read_message": self.read, "read_answer": self.read, "ask_family": self.ask,
                 "check_report": self.flag, "merge_reports": self.merge, "score_road": self.score, "check_video": self.count,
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
        people_did = what_people_did(world)
        if people_did != self.people_did:
            self.people_did, self.steps, self.paused = people_did, 0, False
        if self.paused:
            return {"world": world, "tool": "wait", "target": {}, "why": ""}
        tool, target, why = self.choose(world)
        if self.steps >= MAX_STEPS and tool not in ("wait", "stop"):
            tool, why = "ask_ayesha", ""
            target = {"text": f"I have used {MAX_STEPS} steps. Please check the plan. I will go on after your next choice.", "pause": True}
        return {"world": world, "tool": tool, "target": target, "why": why}

    def choose(self, world):
        """The next tool, what it works on, and why."""
        if everyone_found(world):
            return ("wait" if world["last_tool"] == "stop" else "stop"), {}, ""

        options = []
        for job in self.jobs(world):
            # Of the same kind, the oldest goes first. Only searches differ enough to choose between.
            if self.can_try(job) and (job.tool == "propose_search" or all(o.tool != job.tool for o in options)):
                options.append(job)
        if not options:
            return "wait", {}, ""

        chosen, why = options[0], ""
        if len(options) > 1 and self.chooser and self.now() >= self.rules_until:
            try:
                chosen, why = self.chooser(options, describe(world, still_missing(world), self.silent(world)))
                why = with_names(why, world)
                print(f"   Gemini chose {chosen.tool} from {', '.join(o.tool for o in options)}")
            except Exception as problem:  # no internet, no free questions left, or a strange answer
                self.rules_until = self.now() + RULES_FOR
                print(f"   Gemini could not choose, so our rules do: {type(problem).__name__}: {problem}")
        return chosen.tool, chosen.target, why

    def can_try(self, job):
        tries, again_at = self.failed.get(self.key(job.tool, job.target), (0, 0))
        return self.now() >= again_at and (tries < MAX_TRIES or job.tool in ("read_message", "read_answer"))

    def minutes_since(self, text):
        return (self.clock() - _time(text)).total_seconds() / 60 if text else 0

    def silent(self, world):
        """How many minutes each family has not answered."""
        return {q["report_id"]: self.minutes_since(q.get("created_at")) for q in world["questions"] if not q["answer"]}

    def is_unread(self, report, asked):
        """Asking a question means that the message was read. This is also true after the agent was restarted."""
        return (bool(report["message"]) and not asked and ("message", report["id"]) not in self.done
                and any(report[d] is None for d in ("people_count", "last_time", "last_km")))

    def jobs(self, world):
        """Everything the agent may do now. The order is our fixed rules: without Gemini, the first one is done."""
        reports = [r for r in world["reports"] if is_open(r)]
        number = {r["id"]: i for i, r in enumerate(world["reports"], 1)}
        asked = {r["id"]: [q for q in world["questions"] if q["report_id"] == r["id"]] for r in reports}

        # 1. Read new messages. Also when Ayesha typed something first, or has already confirmed the report
        for r in reports:
            if self.is_unread(r, asked[r["id"]]):
                yield Option("read_message", {"report": r, "text": r["message"], "mark": ("message", r["id"])},
                             f"Report {number[r['id']]} has a new message.")

        # 2. Something is missing: read the answer, or ask, or suggest a phone call
        silent = self.silent(world)
        for r in reports:
            question = ask_family(r)
            if not r["message"] or not question or self.is_unread(r, asked[r["id"]]):
                continue
            name, lacks = f"Report {number[r['id']]}", "the time" if not r.get("last_time") else "the place"
            unread = [q for q in asked[r["id"]] if q["answer"] and ("answer", q["id"]) not in self.done]
            call = None
            if unread:
                q = unread[0]
                text = f"{r['message']}\n{q['question']}\n{q['answer']}"
                yield Option("read_answer", {"report": r, "text": text, "mark": ("answer", q["id"])}, f"The family of {name} answered our question. {lacks.capitalize()} was missing.")
            elif r["checked"]:
                continue  # only Ayesha can change a confirmed report
            elif r["id"] in silent:
                if silent[r["id"]] >= ANSWER_MINUTES:
                    call = f"They have not answered for {ANSWER_MINUTES} minutes."
            elif family_does_not_know(r):
                call = f"They do not know {lacks}. A call may still help."
            elif any(q["question"] == question for q in asked[r["id"]]):
                call = "The family's answer did not give the missing detail."
            else:
                yield Option("ask_family", {"report": r, "question": question}, f"{name}: ask for {lacks}.")
            if call and not r["needs_check"]:
                yield Option("check_report", {"report": r, "why": call}, f"{name}: {call}")

        # 3. Two reports may be about the same people
        yield from self.merges(world, reports, number)

        # 4. Count the people in a new video
        for s in world["searches"]:
            if s["state"] == "approved" and s["video_path"] and s["ai_count"] is None and ("video", s["id"], s["video_path"]) not in self.done:
                yield Option("check_video", {"search": s}, f"The drone video of part {s['part_number']} is here.")

        # 5. Score the road again if anything Ayesha confirmed has changed it
        started, usable, road = world["incident"]["started_at"], reports_to_score(world), on_this_road(world)
        confirmed = [r for r in usable if r["checked"]]
        finished = [s for s in world["searches"] if s["state"] == "done" and s["checked_count"] is not None]
        scores = [float(p["score"]) for p in world["road_parts"]]
        if confirmed:
            new = [round(float(x), 2) for x in score_road(confirmed, finished, started, **road)]
        else:
            new = [20.0] * 5  # nothing is confirmed, so every part is equal
        if any(abs(a - b) > 0.01 for a, b in zip(new, scores)):
            yield Option("score_road", {"scores": new}, "A confirmed report or a finished search changed the scores.")
            return  # never choose a road part from old scores

        # 6. Ask Ayesha to call a family, if their report would change where to search
        if any(not r["checked"] for r in usable):
            chosen = check_report(usable, finished, started, **road)
            for r in usable:
                if r["id"] == chosen and not r["needs_check"] and not r["checked"]:
                    yield Option("check_report", {"report": r, "why": "This report could change where to search."},
                                 f"Report {number[r['id']]} is not confirmed, and it would change the next search.")

        # 7. Suggest the next search, one at a time
        if confirmed:
            yield from self.searches(world, scores, finished, why_there(confirmed, started, world["road_parts"]))

    def merges(self, world, reports, number):
        has_copies = {r["same_as"] for r in world["reports"]}
        known = [r for r in reports if not is_empty(r) and not r["same_as"]]
        for i, r in enumerate(known):
            if r["checked"] or r["id"] in has_copies:
                continue  # only Ayesha can change a confirmed report, and a main report stays the main one
            for other in known[:i] + [o for o in known[i + 1:] if o["checked"]]:
                text = "Maybe the same people: " + " and ".join(
                    f"{x['people'] or 'people not named'} (link made {clock_time(x.get('created_at'))})" for x in (other, r)) + "."
                if merge_reports(other, r) and not said(world, text):  # if Ayesha said no, do not suggest it again
                    yield Option("merge_reports", {"report": r, "other": other, "text": text},
                                 f"Reports {number[other['id']]} and {number[r['id']]} look like the same people.")
                    break

    def searches(self, world, scores, finished, because):
        """Suggest a search, change the one that waits, or first ask Ayesha something."""
        rows, missing = world["searches"], still_missing(world)
        # A video was too dark to trust, and nobody has counted it: look at the same part again with a thermal camera
        dark = [s for i, s in enumerate(rows) if s["id"] in self.dark and s["checked_count"] is None
                and not any(later["part_number"] == s["part_number"] and later["state"] != "suggested" for later in rows[i + 1:])]
        if dark:
            part = dark[-1]["part_number"]
            choices = [{"part_number": part, "view": "thermal", "reason": f"Part {part} needs a thermal search. Its video was too dark to trust."}]
        else:
            choices = search_choices(scores, finished, because)

        if any(s["state"] == "approved" and s["id"] not in self.dark for s in rows):
            return
        waiting = next((s for s in rows if s["state"] == "suggested"), None)
        if waiting:
            # The reason names the agent's own part. If they differ, Ayesha chose another part, so leave it
            is_mine = (waiting["reason"] or "").startswith(f"Part {waiting['part_number']} ")
            if is_mine and waiting["part_number"] not in [c["part_number"] for c in choices]:
                yield Option("propose_search", {"choice": choices[0], "search": waiting}, "The scores changed, so change the waiting suggestion.")
            return

        most = {}
        for s in finished:
            most[s["part_number"]] = max(most.get(s["part_number"], 0), s["checked_count"])  # never count the same people twice
        seen = sum(most.values()) - size([r for r in world["reports"] if r["state"] in ("found", "safe") and not is_merged(r)])
        last = next((s for s in reversed(finished) if s["checked_count"]), None)
        # A family that reported after the last sighting was not part of it, so keep searching for them
        is_new = last and any(last.get("created_at") and r.get("created_at") and _time(r["created_at"]) > _time(last["created_at"]) for r in missing)
        if last and seen >= size(missing) and not is_new:
            text = f"{seen} seen in the videos, {size(missing)} still missing. They could be the same people."
            told = said(world, text)
            if not told:
                yield Option("ask_ayesha", {"text": f"{text} Please mark them as found when rescuers are sure. If not, I will suggest another search in {RESCUE_MINUTES} minutes."},
                             "Enough people were seen. Ask Ayesha if they are the missing ones.")
            if not told or self.minutes_since(told.get("created_at")) < RESCUE_MINUTES:
                return
        elif not last and len(most) == len(scores):
            text = "Every part was searched and nobody was seen. Please call the families again and check the time and the place."
            if not said(world, text):
                yield Option("ask_ayesha", {"text": text}, "Every part was searched. Ask Ayesha to check the details with the families.")

        for c in choices:
            part = c["part_number"]
            times = sum(s["part_number"] == part for s in finished)
            yield Option("propose_search", {"choice": c}, f"Part {part}, {c['view']} camera. Its score is {scores[part - 1]:.0f}%. "
                         f"Searched {times} times so far" + (f", at most {most[part]} people seen there." if times else "."))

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
                reading = name in ("read_message", "read_answer")
                self.failed[key] = (tries, self.now() + (READ_AGAIN if reading and tries >= MAX_TRIES else RETRY_SECONDS))
                print(f"   {name} failed (try {tries}): {type(problem).__name__}: {problem}")
                if tries < MAX_TRIES or key in self.told:
                    return {}
                if reading and not state["target"]["report"]["checked"]:
                    self.store.update("reports", state["target"]["report"]["id"], {"needs_check": True})
                summary = {"check_video": "Could not check this video. Please count the people yourself.",
                           "read_message": "Could not read a message. Please read it yourself and call the family. I will keep trying.",
                           "read_answer": "Could not read an answer. Please read it yourself and call the family. I will keep trying.",
                           }.get(name, "This step did not work. Please check it yourself.")
            if not summary:
                return {}  # nothing new, such as a message read again after a restart
            if state.get("why"):
                summary += f" Why: {state['why']}"
            print(f"   {name}: {summary}")
            self.store.add_step("read_message" if name == "read_answer" else name, summary)
            if key in self.failed:
                self.told.add(key)
            return {}
        return node

    def read(self, target):
        report = target["report"]
        incident = self.store.incident
        found = (self.reader or read_message)(target["text"], incident["started_at"], self.clock(), places_of(incident))
        # Fill in only what is empty, so the agent never changes what Ayesha typed
        new = {d: found[d] for d in DETAILS if found.get(d) not in (None, "") and report.get(d) is None}
        if new.get("people_count") == 0:
            del new["people_count"]  # 0 would mean nobody is missing
        if report.get("checked"):
            summary = self.for_ayesha(report, new)
            self.done.add(target["mark"])
            return summary
        if new:
            self.store.update("reports", report["id"], new)
        self.done.add(target["mark"])  # only after it is saved, so nothing a family wrote gets lost
        if not new and not is_empty(report):
            return None
        full = {**report, **new}
        missing = [name for d, name in (("last_time", "time"), ("last_km", "place")) if full.get(d) is None]
        text = f"Read a report: {full.get('people') or 'people not named'}, {full.get('vehicle') or 'no car named'}."
        return text + (f" The {' and '.join(missing)} is missing." if missing else "")

    def for_ayesha(self, report, new):
        """Only a person can change a confirmed report, so tell Ayesha what the family wrote after that."""
        facts = [f"last contact {clock_time(new['last_time'])}"] if new.get("last_time") else []
        if new.get("last_km") is not None:
            facts.append(f"{new.get('last_place') or 'place'}, km {float(new['last_km']):g}")
        if not facts:
            return None
        text = f"The family of {report.get('people') or 'a confirmed report'} wrote more: {', '.join(facts)}. If it is right, add it with Fix details."
        return None if said(self.store.load(), text) else text

    def ask(self, target):
        self.store.add("questions", {"report_id": target["report"]["id"], "question": target["question"]})
        return f"Asked: {target['question']}"

    def flag(self, target):
        self.store.update("reports", target["report"]["id"], {"needs_check": True})
        people = target["report"].get("people")
        return f"Please call {f'the family of {people}' if people else 'this family'}. {target['why']}"

    def merge(self, target):
        self.store.update("reports", target["report"]["id"], {"same_as": target["other"]["id"]})
        return f"{target['text']} Please compare the car and the names before you confirm."

    def score(self, target):
        scores = target["scores"]
        self.store.save_scores(scores)
        if max(scores) - min(scores) < 0.01:
            return "Every part is equally likely."
        best = scores.index(max(scores))
        return f"Part {best + 1} is the most likely, at {round(scores[best])}%."

    def count(self, target):
        search = target["search"]
        part = search["part_number"]
        try:
            people = check_video(self.store.video_file(search["video_path"]), search["view"])
        except TooDark:
            self.done.add(("video", search["id"], search["video_path"]))
            self.dark.add(search["id"])
            return f"The video of part {part} is too dark to trust, so I did not count. Press No useful video, and I will ask for a thermal search."
        except OnlyThermal:
            self.done.add(("video", search["id"], search["video_path"]))
            return f"I can only count people in thermal video. Please count the people in part {part} yourself."
        self.store.update("searches", search["id"], {"ai_count": people})
        return f"Saw {people} {'person' if people == 1 else 'people'} in part {part}. Please check the count."

    def propose(self, target):
        search = target["choice"]
        if "search" in target:  # the scores changed before Ayesha approved, and only one suggestion can wait
            self.store.update("searches", target["search"]["id"], search)
            return f"Changed the suggestion to part {search['part_number']}. Waiting for approval."
        self.store.add("searches", {**search, "state": "suggested", "incident_id": self.store.incident_id})
        return f"Suggested part {search['part_number']}. Waiting for approval."

    def ask_ayesha(self, target):
        self.paused = bool(target.get("pause"))
        return target["text"]

    def stop(self, target):
        return "Everyone reported missing has been found or is safe. I have stopped searching."


class SupabaseStore:
    """The real data of one flood. agent/pretend.py has a made-up version with the same functions."""

    def __init__(self, db, incident):
        self.db, self.incident, self.incident_id = db, incident, incident["id"]

    def rows(self, table, order="created_at"):
        return self.db.table(table).select("*").eq("incident_id", self.incident_id).order(order).execute().data

    def load(self):
        # Read it every time, because Ayesha can correct when the flood started
        self.incident = self.db.table("incidents").select("*").eq("id", self.incident_id).single().execute().data
        reports = self.rows("reports")
        ids = [r["id"] for r in reports]
        questions = (self.db.table("questions").select("*").in_("report_id", ids).order("created_at").execute().data
                     if ids else [])
        steps = (self.db.table("agent_steps").select("tool, summary, created_at").eq("incident_id", self.incident_id)
                 .order("created_at", desc=True).limit(500).execute().data)[::-1]
        return {"incident": self.incident, "road_parts": self.rows("road_parts", "number"), "reports": reports,
                "questions": questions, "searches": self.rows("searches"), "steps": steps,
                "last_tool": steps[-1]["tool"] if steps else None}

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


class Watch:
    """One agent for every active flood, so a new flood never makes it forget the people missing in another one."""

    def __init__(self, find_floods, new_agent):
        self.find_floods, self.new_agent = find_floods, new_agent
        self.agents, self.names = None, {}

    def look(self):
        """Let every agent do what it can. One flood's problem does not stop the others."""
        floods = {f["id"]: f["name"] for f in self.find_floods()}
        if not floods and self.agents != {}:
            print("There is no active incident. Press New incident area in the control room. I will wait for it.")
        self.agents = self.agents or {}
        for gone in self.agents.keys() - floods.keys():
            print(f"Stopped watching {self.names[gone]}. It is closed.")
            del self.agents[gone]
        for flood, name in floods.items():
            if flood not in self.agents:
                self.agents[flood], self.names[flood] = self.new_agent(flood), name
                print(f"Watching {name}. Press Ctrl+C to stop.")
        for flood, agent in self.agents.items():
            try:
                agent.run_once()
            except Exception as problem:  # such as no internet for a moment
                print(f"   Trying {self.names[flood]} again: {type(problem).__name__}: {problem}")


def main():
    sys.stdout.reconfigure(encoding="utf-8")  # so Windows can also save Urdu questions to a file
    options = argparse.ArgumentParser()
    options.add_argument("--try", action="store_true", dest="by_hand", help="type the messages yourself")
    options.add_argument("--pretend", action="store_true", help="watch a fixed script")
    chosen = options.parse_args()
    if chosen.by_hand or chosen.pretend:
        from agent.pretend import saved_answers, tell_the_story, you_do_the_next_thing

        if chosen.by_hand:
            tell_the_story(next_thing=you_do_the_next_thing, chooser=choose_tool)
        else:
            tell_the_story(reader=saved_answers)
        return

    from agent.db import connect

    db = connect()
    watch = Watch(lambda: db.table("incidents").select("id, name").eq("state", "active").order("started_at").execute().data,
                  lambda flood: Agent(SupabaseStore(db, {"id": flood}), chooser=choose_tool))
    while True:
        try:
            watch.look()
        except Exception as problem:  # such as no internet for a moment
            print(f"   Trying again: {type(problem).__name__}: {problem}")
        time.sleep(LOOK_EVERY)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nStopped.")
