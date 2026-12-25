-- Checks that the database keeps the plan's rules. Run it after 1_tables.sql, and again after any change to it.
-- "Success" means every rule holds. A red error names the rule that is broken. It leaves no data behind.
create or replace function pg_temp.act_as(who text, claims text default '{}') returns void language sql as $$
  select set_config('role', who, true), set_config('request.jwt.claims', claims, true) $$;

-- Runs something that must fail, and fail for the right reason.
create or replace function pg_temp.refuse(rule text, expected text, sql text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if sqlerrm not ilike '%' || expected || '%' then raise exception 'BROKEN: % (%)', rule, sqlerrm; end if;
    return;
  end;
  raise exception 'BROKEN: %', rule;
end $$;

create or replace function pg_temp.confirm(rule text, ok boolean) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'BROKEN: %', rule; end if;
end $$;

do $$
declare
  ayesha text := '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated", "email": "ayesha@test", "app_metadata": {"control_room": true}}';
  stranger text := '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated", "email": "stranger@test", "user_metadata": {"control_room": true}}';
  i uuid; main uuid; twin uuid; s uuid; n int; code text;
  places text := '[{"name": "Bahrain", "km": 0}, {"name": "Kalam", "km": 35}]';
  parts text := (select jsonb_agg(jsonb_build_object('start_km', k * 7, 'end_km', k * 7 + 7, 'line', '[]'::jsonb)) from generate_series(0, 4) k);
  start text := 'select public.start_flood(%L, %L, %L, %L)';
begin
  -- Only AYESHA starts a flood, and only with a whole road
  perform pg_temp.act_as('anon', '{"role": "anon"}');
  perform pg_temp.refuse('the public cannot start a flood', 'permission denied', format(start, 'Rules check', now(), places, parts));
  perform pg_temp.act_as('service_role', '{"role": "service_role"}');
  perform pg_temp.refuse('the agent cannot start a flood', 'permission denied', format(start, 'Rules check', now(), places, parts));
  perform pg_temp.act_as('authenticated', stranger);
  perform pg_temp.refuse('a stranger cannot start a flood', 'row-level security', format(start, 'Rules check', now(), places, parts));
  perform pg_temp.act_as('authenticated', ayesha);
  perform pg_temp.refuse('a road has 5 parts', '5 parts', format(start, 'Rules check', now(), places, '[]'));
  perform pg_temp.refuse('a road has two ends', 'start and an end', format(start, 'Rules check', now(), '[{"name": "Kalam", "km": 0}]', parts));
  perform pg_temp.refuse('two places have two names', 'own name', format(start, 'Rules check', now(), '[{"name": "Kalam", "km": 0}, {"name": "kalam ", "km": 9}]', parts));
  perform pg_temp.refuse('a flood has already started', 'future', format(start, 'Rules check', now() + interval '1 day', places, parts));

  -- AYESHA marks the road and makes two private links
  i := public.start_flood(' Rules check ', now() - interval '1 hour', places::jsonb, parts::jsonb);
  perform pg_temp.confirm('a new flood is active and has its 5 parts in order', (select name = 'Rules check' and state = 'active' and jsonb_array_length(incidents.places) = 2 from public.incidents where id = i)
    and (select array_agg(end_km order by number) = array[7, 14, 21, 28, 35]::numeric[] and min(score) = 20 from public.road_parts where incident_id = i));
  insert into public.reports (incident_id, phone) values (i, '1') returning id, private_code into main, code;
  insert into public.reports (incident_id, phone) values (i, '2') returning id into twin;

  -- THE PUBLIC sees nothing except through the private link
  perform pg_temp.act_as('anon', '{"role": "anon"}');
  perform pg_temp.refuse('the public cannot read reports', 'permission denied', 'select * from public.reports');
  perform pg_temp.refuse('the public cannot save scores', 'permission denied', format('select public.save_scores(%L, array[20,20,20,20,20])', i));
  perform pg_temp.confirm('a wrong link opens nothing', public.family_open('wrong') = '{"ok": false}');
  perform pg_temp.confirm('a family can send a message', public.family_send(code, ' Hamza left Naran '));
  perform pg_temp.confirm('one link holds one message', not public.family_send(code, 'again'));
  perform pg_temp.act_as('authenticated', ayesha);
  perform pg_temp.refuse('a flood with missing people cannot be closed', 'still missing', format('update public.incidents set state = ''closed'' where id = %L', i));

  -- A STRANGER who signs up sees nothing and changes nothing
  perform pg_temp.act_as('authenticated', stranger);
  select count(*) into n from public.reports;
  perform pg_temp.confirm('a stranger who signs up sees no reports', n = 0);
  update public.reports set checked = true; get diagnostics n = row_count;
  perform pg_temp.confirm('a stranger who signs up changes no reports', n = 0);
  perform pg_temp.refuse('a stranger cannot make a link', 'row-level security', format('insert into public.reports (incident_id) values (%L)', i));

  -- THE AGENT reads, asks and suggests
  perform pg_temp.act_as('service_role', '{"role": "service_role"}');
  update public.reports set people = 'Hamza and 2 friends', people_count = 3, last_km = 0, needs_check = true where id = main;
  insert into public.questions (report_id, question) values (main, 'When did you last speak to him?');
  perform pg_temp.refuse('a family gets one question at a time', 'one_open_question', format('insert into public.questions (report_id, question) values (%L, ''Where?'')', main));
  perform public.save_scores(i, array[3.2, 3.1, 29.9, 52.8, 11]);
  perform pg_temp.refuse('scores add up to 100', 'add up to 100', format('select public.save_scores(%L, array[1,1,1,1,1])', i));
  perform pg_temp.refuse('no part drops to 0%', 'score', format('select public.save_scores(%L, array[0,20,20,30,30])', i));
  insert into public.searches (incident_id, part_number, reason, state) values (i, 4, 'Most likely', 'suggested') returning id into s;
  perform pg_temp.refuse('one suggestion waits at a time', 'one_open_suggestion', format('insert into public.searches (incident_id, part_number) values (%L, 3)', i));
  insert into public.agent_steps (incident_id, tool, summary) values (i, 'propose_search', 'Suggested part 4.');
  -- but it cannot do a person's job
  perform pg_temp.refuse('the agent cannot confirm a report', 'permission denied', 'update public.reports set checked = true');
  perform pg_temp.refuse('the agent cannot mark people found', 'permission denied', 'update public.reports set state = ''found''');
  perform pg_temp.refuse('the agent cannot approve a search', 'permission denied', 'update public.searches set state = ''approved''');
  perform pg_temp.refuse('the agent cannot add an approved search', 'only a person', format('insert into public.searches (incident_id, part_number, state) values (%L, 4, ''approved'')', i));
  perform pg_temp.refuse('the agent cannot check its own count', 'permission denied', 'update public.searches set checked_count = 0');
  perform pg_temp.refuse('the agent cannot delete reports', 'permission denied', 'delete from public.reports');
  perform pg_temp.refuse('the agent cannot rewrite its steps', 'permission denied', 'update public.agent_steps set summary = ''x''');

  -- THE FAMILY answers
  perform pg_temp.act_as('anon', '{"role": "anon"}');
  perform pg_temp.confirm('a family sees the question', public.family_open(code) ->> 'question' = 'When did you last speak to him?');
  perform pg_temp.confirm('a family can answer', public.family_answer(code, '2:10'));

  -- AYESHA confirms and approves
  perform pg_temp.act_as('authenticated', ayesha);
  update public.reports set checked = true where id = main;
  perform pg_temp.confirm('confirming ends the request to call', (select not needs_check from public.reports where id = main));
  update public.searches set state = 'approved', approved_by = 'somebody else' where id = s;
  perform pg_temp.confirm('the database records who approved, and when', (select approved_by = 'ayesha@test' and approved_at is not null from public.searches where id = s));
  perform pg_temp.refuse('an approved search keeps its part', 'already approved', format('update public.searches set part_number = 3 where id = %L', s));
  perform pg_temp.refuse('nobody deletes reports', 'permission denied', 'delete from public.reports');

  -- THE AGENT counts, and leaves confirmed details alone
  perform pg_temp.act_as('service_role', '{"role": "service_role"}');
  update public.searches set ai_count = 0 where id = s;
  perform pg_temp.refuse('the agent cannot change a confirmed report', 'person confirmed', format('update public.reports set last_km = 60 where id = %L', main));
  update public.reports set same_as = main where id = twin;  -- it may suggest a merge

  -- AYESHA finishes the search, merges the reports and marks the group found
  perform pg_temp.act_as('authenticated', ayesha);
  update public.searches set state = 'done', checked_count = 0 where id = s;
  perform pg_temp.refuse('two reports cannot be merged into each other', 'main report', format('update public.reports set same_as = %L where id = %L', twin, main));
  update public.reports set checked = true where id = twin;
  update public.reports set state = 'found' where id = main;
  perform pg_temp.confirm('a merged report closes with its main report', (select state = 'found' from public.reports where id = twin));
  perform pg_temp.act_as('anon', '{"role": "anon"}');
  perform pg_temp.confirm('the private link closes when the group is found', public.family_open(code) = '{"ok": false}');

  -- AYESHA closes the flood when nobody is missing. A family that writes later opens it again
  perform pg_temp.act_as('authenticated', ayesha);
  insert into public.reports (incident_id, phone) values (i, '3') returning private_code into code;
  update public.incidents set state = 'closed' where id = i;
  perform pg_temp.confirm('a flood closes when nobody is missing', (select state = 'closed' from public.incidents where id = i));
  perform pg_temp.act_as('anon', '{"role": "anon"}');
  perform pg_temp.confirm('a late family can still write', public.family_send(code, 'My brother left Kalam'));
  perform pg_temp.act_as('authenticated', ayesha);
  perform pg_temp.confirm('a late message opens the flood again', (select state = 'active' from public.incidents where id = i));

  raise exception using errcode = 'JUGOK';  -- undo everything above
exception when sqlstate 'JUGOK' then
  raise notice 'Every rule holds.';
end $$;
