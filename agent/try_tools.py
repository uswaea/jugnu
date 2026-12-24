"""Runs every tool once with the example from the plan. From the main folder: python -m agent.try_tools"""
from agent.tools.ask_family import ask_family
from agent.tools.check_report import check_report
from agent.tools.check_video import check_video
from agent.tools.propose_search import propose_search
from agent.tools.read_message import read_message
from agent.tools.score_road import score_road

FLOOD = "2026-08-10T16:00:00+05:00"
MESSAGE = "My brother Hamza left Naran in a white Corolla with two friends. They were going to Chilas."

report = {"id": "report-1", "state": "open", "checked": False, **read_message(MESSAGE, FLOOD)}
print("1. Read the message:", report["people"], "in a", report["vehicle"])
print("2. Ask the family:", ask_family(report))
report["last_time"] = "2026-08-10T14:10:00+05:00"
print("3. Ask Ayesha to check:", check_report([report], [], FLOOD))
report["checked"] = True

scores = score_road([report], [], FLOOD)
search = {**propose_search(scores), "state": "approved", "checked_count": None}
print("4. Scores:", [round(s) for s in scores], "->", search["reason"])
try:
    print("5. People seen in the video:", check_video("public/videos/empty-thermal.mp4", "thermal"))
except (FileNotFoundError, ImportError) as problem:  # the clip is on Drive, and only Laiba needs the model
    print("5. Video not checked, so this example pretends nobody was seen:", problem)

search.update(state="done", checked_count=0)
scores = score_road([report], [search], FLOOD)
print("6. After nobody is seen:", [round(s) for s in scores], "->", propose_search(scores)["reason"])
