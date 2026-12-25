![Jugnu: your light in the dark](jugnu-banner.png)

# Jugnu

**Your light in the dark.** Shows where to search next, and why.

> میں راہ میں روشنی کروں گا
>
> *"I will light the way."* The jugnu (firefly) in Iqbal's poem *Hamdardi*, to a bird lost in the dark.

Jugnu turns a family's message into a suggested place to search, and explains why. A person in the control room approves every search.

Built by **Team Aura(t)** for HackX 2026.

> **Status:** a hackathon demo. The example is one road, Naran to Babusar, and the control room can add other mountain roads. No rescue agency uses it yet. The flood, the family and the SMS are simulated, and the drone videos are recorded.

## The problem

Rescuers cannot help people they do not know are missing, and a drone needs a place to go.

- **Unclear reports:** rescuers need a place and a number they can act on.
- **Limited sight:** drones miss people indoors, under trees or in deep shadow.
- **Failed networks:** the August 2025 floods damaged [over 200 telecom sites](https://www.brecorder.com/news/amp/40378735) in Swat, Buner and Shangla.

In a survey of those three districts, 530 households said they needed rescue. Of these, 95.5% said rescue services never reached them, according to [the World Bank](https://www.worldbank.org/en/news/feature/2026/09/03/preparing-better-for-monsoons-lessons-from-the-2025-flash-floods-in-pakistan).

## How it works

1. **Tell:** the family opens a private link and answers a short chat in Urdu, Roman Urdu or English. No app and no login.
2. **Check:** AI fills in who is missing, their car, and the last place and time. An officer corrects it and presses Confirmed.
3. **Score:** the road is split into 5 parts. Jugnu works out how far the car could have driven before the incident, and gives each part a percentage.
4. **Approve:** Jugnu suggests the most likely part and gives the reason. Nothing is sent until the officer approves.
5. **Search:** AI counts the people in the thermal drone video, and the officer checks the count.
6. **Search again:** if nobody was seen, that part becomes less likely and Jugnu suggests the next one. No part ever drops to 0%.

## Who it is for

- **Rescue control rooms** use the dashboard: the map, the reports, the searches and every step the agent took.
- **Families of missing people** use the private link.

Jugnu is made to work alongside services such as NDMA and Rescue 1122. It does not fly drones.

## What it is built with

| Part | What it does |
| --- | --- |
| Gemini | Reads messages in Urdu, Roman Urdu and English. It leaves out what the message does not say. |
| YOLO11, trained by us | Counts people in thermal drone video. |
| LangGraph | Runs the agent's steps, and stops when a person must decide. |
| Python, not AI | Scores the road, so every number can be explained. |
| Supabase and React | Keep the data, enforce the rules below and update the dashboard live. |

On the validation images of the public [HIT-UAV dataset](https://github.com/suojiashun/HIT-UAV-Infrared-Thermal-Dataset), 91% of the people our model marked were real, and it found 89% of the people there. These are city images. It has not been tested in mountains yet.

## Responsible by design

- A person confirms every report and approves every search. The database refuses if the agent tries to.
- Only the control room can read reports. The private link never shows names, messages or phone numbers.
- There is no face recognition. The AI only gives a number.
- No area is ever marked "safe", because the AI can miss people.

## What comes next

- Sending real SMS
- Incidents in towns and villages, not only along a road
- Before real use: agree how long data is kept, and use a paid AI plan that does not train on messages

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5173/dashboard for the control room, or http://localhost:5173/report?code=demo for the family page.

All reports in the app are made-up demo data.

### Connect the database

Without this, the app uses made-up data. In a [Supabase](https://supabase.com) project, open the SQL Editor and run these files from the `supabase` folder, in order:

1. `1_tables.sql`: the tables, and who can do what. Run it once.
2. `2_example.sql`: the example road. Run it again at any time to reset the demo, then restart the agent. Or press **Reset demo** on the dashboard: a running agent follows by itself.
3. `3_control_room.sql`: lets a login into the control room. A login that is not on this list sees nothing.
4. `4_check_rules.sql`: checks that the database keeps our rules. "Success" means they all hold.

Then copy `.env.example` to `.env` and fill it in.

### Run the agent

Only one laptop needs this. You need Python 3.10 or newer, and the two demo videos. They are not on GitHub: `public/videos/README.txt` says where to download them.

```
pip install -r agent/requirements.txt
python -m agent.main --pretend
```

This plays the whole story without a database or a Gemini key. For the real one, copy `agent/.env.example` to `agent/.env`, fill it in, and run `python -m agent.main`.

To run the tests: `python -m pytest agent`.

### Add another road

1. In the control room, press **New incident area**. It can be a flood, a landslide or anything else that closed a road.
2. Press the map where the area starts, then where it ends. Jugnu finds the road and cuts it into 5 parts.
3. Check the names, the time it happened and the places on the road. Families will name these places.
4. Press **Mark the incident area**. A running agent starts to watch it by itself, and keeps watching the others.

Choose a mountain road of 2 to 200 km. The driving speeds in `agent/tools/score_road.py` are our own guesses for mountain roads.
The road and the places come from OpenStreetMap, so this step needs the internet.

## Team

**Aura(t)**, HackX 2026
