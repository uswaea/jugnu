"""Gemini chooses the agent's next tool.

Python lists what is allowed right now (Agent.jobs in main.py). Gemini gets that list and the situation, calls one of
the tools, and says why. Python then checks that the choice was on the list. So Gemini can never approve a search,
confirm a report, mark anyone as found, or do anything else that only a person may do: those are never on the list.

Gemini gets numbers only. No names, phone numbers, messages or private links.
"""
import re
from dataclasses import dataclass

from google.genai import types

from agent.gemini import ask_gemini

MODEL = "gemini-3.5-flash-lite"  # the same light model as read_message

GOAL = """You help a rescue control room after an incident, such as a flood or a landslide, on a mountain road.
Your goal: find every missing person on this road, or ask a human when you cannot.
Call exactly one tool: the one that helps the missing people most right now.

How to choose:
- First understand people: read new messages and answers before anything else.
- Then count the people in a new video, because the next search depends on it.
- A phone call takes a person's time. Ask for one only when it can change the search or a family is stuck.
- When some people were seen and others are still missing, look at the same part once more if it was searched only once.
  If a second search there showed nobody new, go on to the next part.
- When every part was searched and nobody was seen, ask Ayesha before you search again.

Ayesha is the officer in the control room. She approves every search.
In "why", give Ayesha the reason in one short, simple sentence. Use only facts from the situation.
Never say that a place is safe or that somebody is dead."""

TOOLS = {
    "read_message": "Read a new message from a family and pull out the details.",
    "read_answer": "Read a family's answer to our question.",
    "ask_family": "Ask the family one question on their private page.",
    "check_report": "Ask Ayesha to call a family.",
    "merge_reports": "Tell Ayesha that two reports may be about the same people. She decides.",
    "score_road": "Work out again how likely each road part is.",
    "check_video": "Count the people in a new drone video.",
    "propose_search": "Suggest one road part for the next drone search. Ayesha must approve it.",
    "ask_ayesha": "Tell Ayesha something that only a person can decide.",
}
# If Gemini writes one of these, its reason is not shown. Jugnu never calls a place safe or a person dead.
NEVER_SAY = re.compile(r"\b(safe|safely|dead|died|dies|dying|death|bodies|corpses?|killed|drowned)\b", re.I)


@dataclass
class Option:
    """One thing the agent may do now."""
    tool: str
    target: dict  # what the tool works on
    about: str    # for Gemini: what this would do, without names, phone numbers or messages


def choose_tool(options: list[Option], situation: str) -> tuple[Option, str]:
    """Return the option that Gemini chose, and why. Raises an error if there is no usable choice."""
    by_letter = {chr(65 + i): option for i, option in enumerate(options)}
    functions = []
    for tool in dict.fromkeys(o.tool for o in options):
        letters = [letter for letter, o in by_letter.items() if o.tool == tool]
        functions.append(types.FunctionDeclaration(name=tool, description=TOOLS[tool], parameters_json_schema={
            "type": "object", "required": ["option", "why"], "properties": {
                "option": {"type": "string", "enum": letters, "description": "The letter from the list."},
                "why": {"type": "string", "description": "One short sentence for Ayesha."}}}))

    listed = "\n".join(f"{letter}. {o.tool}: {o.about}" for letter, o in by_letter.items())
    answer = ask_gemini(
        f"SITUATION\n{situation}\n\nWHAT YOU CAN DO NOW\n{listed}", model=MODEL, max_wait=3, temperature=0,
        system_instruction=GOAL, tools=[types.Tool(function_declarations=functions)],
        tool_config=types.ToolConfig(function_calling_config=types.FunctionCallingConfig(mode="ANY")),
        automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
        http_options=types.HttpOptions(timeout=15_000))

    call = (answer.function_calls or [None])[0]
    chosen = by_letter.get(str((call.args or {}).get("option"))) if call else None
    if not chosen or chosen.tool != call.name:
        raise ValueError("Gemini chose something that is not on the list")
    why = " ".join(str(call.args.get("why") or "").split())
    return chosen, "" if NEVER_SAY.search(why) else why[:200]


def describe(world: dict, reports_missing: list[dict], minutes: dict) -> str:
    """The situation in numbers. minutes: report id -> how long its family has not answered."""
    lines = [f"People still missing in confirmed reports: {sum(r.get('people_count') or 1 for r in reports_missing)}."]
    for i, r in enumerate(world["reports"], 1):
        if not r.get("message") and r.get("people") is None and r.get("people_count") is None:
            continue  # a private link that nobody has used yet
        facts = [f"{r['people_count']} people" if r.get("people_count") else "number of people not known",
                 r["state"] if r["state"] in ("found", "safe") else "still missing",
                 "confirmed" if r["checked"] else "not confirmed",
                 "time known" if r.get("last_time") else "time missing",
                 "place known" if r.get("last_km") is not None else "place missing"]
        if r["id"] in minutes:
            facts.append(f"our question has waited {minutes[r['id']]:.0f} minutes for an answer")
        lines.append(f"Report {i}: {', '.join(facts)}.")
    lines.append("Scores: " + ", ".join(f"part {p['number']} {float(p['score']):.0f}%" for p in world["road_parts"]) + ".")
    for s in world["searches"]:
        count = s.get("checked_count")
        result = {"suggested": "waits for approval", "approved": "approved, no result yet"}.get(
            s["state"], "no useful video" if count is None else f"{count} people seen")
        lines.append(f"Drone search of part {s['part_number']}: {result}.")
    return "\n".join(lines)
