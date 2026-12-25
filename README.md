![Jugnu: your light in the dark](jugnu-banner.png)

# Jugnu

**Your light in the dark.** Shows where to search next, and why.

> میں راہ میں روشنی کروں گا
>
> *"I will light the way."* The jugnu (firefly) in Iqbal's poem *Hamdardi*, to a bird lost in the dark.

Jugnu uses AI and drone video to find missing people in disasters. It counts the people a drone can see, compares that with the number reported missing, and shows how many are still unaccounted for.

Built by **Team Aura(t)** for HackX 2026.

> **Status:** in development during the hackathon. The drone feed is simulated with recorded video, so no drone hardware is needed.

## The problem

Rescuers cannot help people they do not know are missing.

- **Unclear reports:** rescuers need a place and a number they can act on.
- **Limited sight:** drones miss people indoors, under trees or in deep shadow.
- **Failed networks:** the August 2025 floods damaged [over 200 telecom sites](https://www.brecorder.com/news/amp/40378735) in Swat, Buner and Shangla.

In a World Bank survey of those three districts, 530 households said they needed rescue. Of these, [95.5% said rescue services never reached them](https://www.worldbank.org/en/news/feature/2026/09/03/preparing-better-for-monsoons-lessons-from-the-2025-flash-floods-in-pakistan).

## Our solution

Jugnu compares how many people were **reported** missing with how many were **seen**. If 6 are reported and 4 are seen, 2 are unaccounted for.

1. **Flag:** anyone reports a place, people and danger, or presses SOS.
2. **Decide:** Jugnu suggests a rescue team, a drone search, or both.
3. **Search:** AI counts people in normal and thermal drone video.
4. **Compare:** the app shows how many people are unaccounted for.
5. **Act:** a human approves, and the nearest suitable team is alerted in Urdu.

## Who it is for

- Families and witnesses who need to report missing people
- Tourists, trekkers and skiers in northern areas with weak signals
- Rescue agencies, NGOs and their sub-teams

There are two dashboards: one for the public to report, and one for rescue teams to respond.

## How it uses AI

| Where | What it does |
| --- | --- |
| Seeing people | A model already trained on drone images finds and counts people. A thermal view helps at night. |
| Understanding reports | A language model turns an Urdu voice or text report into a place, a number of people and a danger level. |
| Planning the response | An AI agent suggests a team, a drone search or both, and plans again when things change. |

## Responsible by design

- A human approves every drone search and every dispatch.
- People are pixelated before images are shared, and there is no face recognition.
- Only the assigned team sees a survivor's exact location.
- No area is ever marked "safe", because the AI can miss people.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5173/dashboard for rescue teams, or http://localhost:5173/report for the public app.

All reports in the app are made-up demo data.

### Connect the database

Without this, the app uses made-up data. In a [Supabase](https://supabase.com) project, open the SQL Editor and run these files from the `supabase` folder, in order:

1. `1_tables.sql`: the tables, and who can do what. Run it once.
2. `2_example.sql`: the example road. Run it again at any time to reset the demo.
3. `3_control_room.sql`: lets a login into the control room. A login that is not on this list sees nothing.
4. `4_check_rules.sql`: checks that the database keeps our rules. "Success" means they all hold.

Then copy `.env.example` to `.env` and fill it in. The laptop that runs the agent also needs `agent/.env`.

### Add another road

1. In the control room, press **New flood**.
2. Press the map where the flooded road starts, then where it ends. Jugnu finds the road and cuts it into 5 parts.
3. Check the names, the time it flooded and the places on the road. Families will name these places.
4. Press **Start this flood**. A running agent starts to watch it by itself, and keeps watching the other floods.

Choose a mountain road of 2 to 200 km. The driving speeds in `agent/tools/score_road.py` are our own guesses for mountain roads.
The road and the places come from OpenStreetMap, so this step needs the internet.

## Team

**Aura(t)**, HackX 2026
