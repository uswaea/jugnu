-- Jugnu tables. Paste this whole file into the Supabase SQL Editor and press Run, once.
-- Field names are shared by everyone. Tell the others before changing one.

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  started_at timestamptz not null default now(),
  state text not null default 'active' check (state in ('active', 'closed')),
  created_at timestamptz not null default now()
);

create table public.road_parts (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents on delete cascade,
  number int not null check (number between 1 and 5),
  start_km numeric not null,
  end_km numeric not null,
  line jsonb not null,                                   -- [[lat, lng], ...]
  score numeric not null default 20 check (score between 0 and 100),
  unique (incident_id, number)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents on delete cascade,
  message text check (length(message) <= 1000),          -- empty until the family sends it
  people text,                                           -- names, such as 'Hamza and 2 friends'
  people_count int check (people_count > 0),
  vehicle text,
  last_place text,
  last_km numeric,
  last_time timestamptz,
  direction text,
  phone text,
  private_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  state text not null default 'open' check (state in ('open', 'seen', 'found', 'safe')),
  same_as uuid references public.reports on delete set null,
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

create table public.searches (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents on delete cascade,
  part_number int not null check (part_number between 1 and 5),
  reason text,
  state text not null default 'suggested' check (state in ('suggested', 'approved', 'done')),
  view text not null default 'thermal' check (view in ('normal', 'thermal')),
  video_path text,
  ai_count int check (ai_count >= 0),                    -- empty means not counted yet, never 0
  checked_count int check (checked_count >= 0),
  approved_by text,
  approved_at timestamptz,
  found_lat double precision,
  found_lng double precision,
  created_at timestamptz not null default now()
);

create table public.agent_steps (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents on delete cascade,
  tool text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

-- WHO CAN READ WHAT
-- The control room (logged in) can use every table. The public can use none of them.
do $$
declare t text;
begin
  foreach t in array array['incidents', 'road_parts', 'reports', 'questions', 'searches', 'agent_steps'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "control room" on public.%I for all to authenticated using (true) with check (true)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
    execute format('alter publication supabase_realtime add table public.%I', t);  -- live updates
  end loop;
end $$;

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

-- DRONE VIDEOS: a private folder that only the control room can open.
insert into storage.buckets (id, name, public) values ('videos', 'videos', false) on conflict (id) do nothing;
create policy "control room reads videos" on storage.objects for select to authenticated using (bucket_id = 'videos');
create policy "control room adds videos" on storage.objects for insert to authenticated with check (bucket_id = 'videos');
