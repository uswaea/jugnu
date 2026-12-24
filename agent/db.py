"""The agent's connection to Supabase. It uses the secret key, so keep it off the website and GitHub.

The database lets the agent do only this. "Permission denied" means a person must do it on the dashboard.
    reports      read, and fill in the details of a report that is not confirmed yet
                 (checked and same_as filled in = merged: do not score it, its main report counts)
    questions    read, and add one (a family gets one open question at a time)
    searches     read, add a suggestion, change a waiting one, and save ai_count
    agent_steps  read and add
    scores       db.rpc("save_scores", {"incident": incident_id, "scores": scores}).execute()
Send only the fields you change. Do not save a whole report back.
"""
import os
from pathlib import Path

from dotenv import load_dotenv
from supabase import create_client

load_dotenv(Path(__file__).with_name(".env"))


def connect():
    return create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
