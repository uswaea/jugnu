-- Jugnu tables. Paste this whole file into the Supabase SQL Editor and press Run, once.
-- Field names are shared by everyone. Tell the others before changing one.

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  started_at timestamptz not null default now(),         -- when the road flooded
  state text not null default 'active' check (state in ('active', 'closed')),
  places jsonb not null default '[]' check (jsonb_typeof(places) = 'array'),
                                                         -- [{"name": "Naran", "km": 0}, ...] from the start of the road
                                                         -- to its end. Families name them. Empty: the example road
  created_at timestamptz not null default now()
);

create table public.road_parts (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents on delete cascade,
  number int not null check (number between 1 and 5),
  start_km numeric not null,
  end_km numeric not null check (end_km > start_km),
  line jsonb not null,                                   -- [[lat, lng], ...]
  score numeric not null default 20 check (score > 0 and score <= 100),  -- never 0: the drone can miss people
  unique (incident_id, number)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents on delete cascade,
  message text check (length(message) <= 1000),          -- empty until the family sends it. Hide the report until it
                                                         -- has a message, or people typed in by hand
  people text,                                           -- names, such as 'Hamza and 2 friends'
  people_count int check (people_count > 0),
  vehicle text,
  last_place text,
  last_km numeric check (last_km >= 0),
  last_time timestamptz,
  direction text,
  phone text,
  private_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  state text not null default 'open' check (state in ('open', 'seen', 'found', 'safe')),
  same_as uuid references public.reports on delete set null check (same_as <> id),
                                                         -- not checked: the agent suggests a merge. checked: merged
  checked boolean not null default false,                -- Ayesha pressed Confirmed
  needs_check boolean not null default false,            -- the agent asks Ayesha to call this family
  created_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports on delete cascade,
  question text not null,
  answer text check (length(answer) <= 1000),
  created_at timestamptz not null default now()
);
-- A family sees one question at a time.
create unique index one_open_question on public.questions (report_id) where answer is null;

create table public.searches (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents on delete cascade,
  part_number int not null check (part_number between 1 and 5),
  reason text,
  state text not null default 'suggested' check (state in ('suggested', 'approved', 'done')),
  view text not null default 'thermal' check (view in ('normal', 'thermal')),
  video_path text,
  ai_count int check (ai_count >= 0),                    -- empty means not counted yet, never 0
  checked_count int check (checked_count >= 0),          -- what a person saw. Only 0 here dims the part
  approved_by text,                                      -- filled in by the database
  approved_at timestamptz,                               -- filled in by the database
  found_lat double precision,
  found_lng double precision,
  created_at timestamptz not null default now()
);
-- One suggestion waits at a time. If the scores change before approval, update that row.
create unique index one_open_suggestion on public.searches (incident_id) where state = 'suggested';

create table public.agent_steps (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents on delete cascade,
  tool text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

-- WHO CAN READ WHAT
-- The control room: a login that 3_control_room.sql let in. Signing up alone gives nothing.
create function public.is_control_room() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'control_room')::boolean, false)
$$;

do $$
declare t text;
begin
  foreach t in array array['incidents', 'road_parts', 'reports', 'questions', 'searches', 'agent_steps'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "control room" on public.%I for all to authenticated
                    using ((select public.is_control_room())) with check ((select public.is_control_room()))', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);  -- then allow only what is below
    execute format('grant select on public.%I to authenticated, service_role', t);
    execute format('alter publication supabase_realtime add table public.%I', t);         -- live updates
  end loop;
end $$;

-- What the control room can change. Nobody can delete anything from the app.
grant insert, update on public.incidents, public.reports, public.questions, public.searches to authenticated;
grant insert on public.road_parts to authenticated;

-- What the agent (service_role, the secret key) can change. "Permission denied" means a person must do it.
-- It cannot confirm a report, mark people found or safe, approve or finish a search, or fill in checked_count.
grant update (people, people_count, vehicle, last_place, last_km, last_time, direction, same_as, needs_check)
  on public.reports to service_role;
grant insert (report_id, question) on public.questions to service_role;
grant insert (incident_id, part_number, reason, view, state), update (part_number, reason, view, ai_count)
  on public.searches to service_role;
grant insert (incident_id, tool, summary) on public.agent_steps to service_role;

-- The agent saves all 5 scores at once: db.rpc("save_scores", {"incident": id, "scores": scores}).execute()
create function public.save_scores(incident uuid, scores numeric[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if cardinality(scores) is distinct from 5 or abs((select sum(s) from unnest(scores) s) - 100) > 0.5 then
    raise exception 'Give 5 scores that add up to 100. Do not round them.';
  end if;
  update public.road_parts p set score = scores[p.number] where p.incident_id = save_scores.incident;
  if not found then raise exception 'This incident has no road parts.'; end if;
end $$;
revoke execute on function public.save_scores(uuid, numeric[]) from public, anon, authenticated;
grant execute on function public.save_scores(uuid, numeric[]) to service_role;

-- RULES FOR REPORTS
create function public.protect_report() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.checked and current_user = 'service_role'
     and (new.people, new.people_count, new.vehicle, new.last_place, new.last_km, new.last_time, new.direction, new.same_as)
         is distinct from
         (old.people, old.people_count, old.vehicle, old.last_place, old.last_km, old.last_time, old.direction, old.same_as) then
    raise exception 'A person confirmed this report, so only a person can change it.';
  end if;

  if new.checked then new.needs_check := false; end if;  -- the phone call is done

  -- Merge into one main report. Two reports merged into each other would both leave the missing list.
  if new.same_as is not null then
    perform 1 from public.reports where id = new.same_as for update;
    if exists (select 1 from public.reports where id = new.same_as and (same_as is not null or incident_id <> new.incident_id))
       or exists (select 1 from public.reports where same_as = new.id) then
      raise exception 'Merge into the main report. It cannot be merged into another one.';
    end if;
  end if;
  return new;
end $$;
create trigger protect_report before insert or update on public.reports
  for each row execute function public.protect_report();

-- When the main report is found or safe, its merged reports are too, and their private links close.
create function public.update_merged_reports() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.reports set state = new.state
  where same_as = new.id and checked and state <> new.state;
  return null;
end $$;
create trigger update_merged_reports after update of state on public.reports
  for each row when (old.state <> new.state) execute function public.update_merged_reports();

-- RULES FOR SEARCHES: a person approves, and the database writes down who and when.
create function public.protect_search() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.state <> 'suggested' then
    if new.state = 'suggested' or (new.incident_id, new.part_number, new.view) is distinct from (old.incident_id, old.part_number, old.view) then
      raise exception 'This search is already approved. Suggest a new one instead.';
    end if;
    new.approved_by := old.approved_by;
    new.approved_at := old.approved_at;
  elsif new.state = 'suggested' then
    new.approved_by := null;
    new.approved_at := null;
  elsif current_user = 'service_role' then
    raise exception 'Only a person can approve a search.';
  else
    new.approved_by := coalesce(auth.jwt() ->> 'email', current_user);
    new.approved_at := now();
  end if;
  return new;
end $$;
create trigger protect_search before insert or update on public.searches
  for each row execute function public.protect_search();

-- NEW FLOOD: the control room draws the road. The flood and its 5 parts are saved together, or not at all.
create function public.start_flood(flood_name text, flooded_at timestamptz, road_places jsonb, parts jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  flood uuid;
  good int;
begin
  if coalesce(trim(flood_name), '') = '' then raise exception 'The flood needs a name.'; end if;
  if flooded_at is null or flooded_at > now() + interval '10 minutes' then
    raise exception 'The flood needs a start time that is not in the future.';
  end if;
  select count(distinct lower(trim(p ->> 'name'))) into good from jsonb_array_elements(road_places) p
  where trim(p ->> 'name') <> '' and (p ->> 'km')::numeric >= 0;
  if good < 2 or good <> jsonb_array_length(road_places) then
    raise exception 'The road needs a start and an end, and every place needs its own name and km.';
  end if;
  if jsonb_array_length(parts) is distinct from 5 then raise exception 'The road needs 5 parts.'; end if;

  insert into public.incidents (name, started_at, places) values (trim(flood_name), flooded_at, road_places) returning id into flood;
  insert into public.road_parts (incident_id, number, start_km, end_km, line)
  select flood, n, (p ->> 'start_km')::numeric, (p ->> 'end_km')::numeric, p -> 'line'
  from jsonb_array_elements(parts) with ordinality as part(p, n);
  return flood;
end $$;
revoke execute on function public.start_flood(text, timestamptz, jsonb, jsonb) from public, anon, service_role;
grant execute on function public.start_flood(text, timestamptz, jsonb, jsonb) to authenticated;

-- CLOSING A FLOOD: never while someone is missing. Closing hides its list, and the agent stops watching it.
create function public.protect_incident() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.reports r where r.incident_id = new.id and r.state in ('open', 'seen')
             and (r.message is not null or r.people is not null or r.people_count is not null)) then
    raise exception 'People are still missing on this road, so it cannot be closed.';
  end if;
  return new;
end $$;
create trigger protect_incident before update of state on public.incidents
  for each row when (old.state = 'active' and new.state = 'closed') execute function public.protect_incident();

-- A family can still use a link after the flood was closed. Then it opens again, so nobody is missed.
create function public.reopen_incident() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Wait here if someone is closing it right now. Without this, both could miss each other.
  perform 1 from public.incidents where id = new.incident_id for update;
  update public.incidents set state = 'active' where id = new.incident_id and state = 'closed';
  return null;
end $$;
create trigger reopen_incident after insert or update of message on public.reports
  for each row when (new.message is not null) execute function public.reopen_incident();

-- THE FAMILY PAGE
-- It only ever calls these three functions with the code from the private link.
-- They never return names, messages or phone numbers.
create function public.family_open(code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object(
        'ok', true,
        'sent', r.message is not null,
        'question', (select q.question from public.questions q
                     where q.report_id = r.id and q.answer is null
                     order by q.created_at desc limit 1))
     from public.reports r
     where r.private_code = code and r.state in ('open', 'seen')),
    '{"ok": false}'::jsonb)
$$;

create function public.family_send(code text, message text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(trim(family_send.message), '') = '' then return false; end if;
  update public.reports r set message = trim(family_send.message)
  where r.private_code = code and r.state = 'open' and r.message is null;
  return found;
end $$;

create function public.family_answer(code text, answer text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(trim(family_answer.answer), '') = '' then return false; end if;
  update public.questions set answer = trim(family_answer.answer)
  where id = (select q.id from public.questions q join public.reports r on r.id = q.report_id
              where r.private_code = code and r.state in ('open', 'seen') and q.answer is null
              order by q.created_at desc limit 1);
  return found;
end $$;

revoke execute on function public.family_open(text), public.family_send(text, text), public.family_answer(text, text) from public;
grant execute on function public.family_open(text), public.family_send(text, text), public.family_answer(text, text) to anon, authenticated;

-- DRONE VIDEOS: a private folder that only the control room can open. Up to 50 MB each.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', false, 52428800, array['video/*'])
on conflict (id) do update set public = false, file_size_limit = 52428800, allowed_mime_types = array['video/*'];
create policy "control room reads videos" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and (select public.is_control_room()));
create policy "control room adds videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and (select public.is_control_room()));
