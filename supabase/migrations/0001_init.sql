-- Group Decision Matrix: initial schema, RLS, and RPCs.
create extension if not exists pgcrypto;

-- ============================================================
-- TABLES
-- ============================================================

create table decisions (
  id uuid primary key default gen_random_uuid(),
  facilitator_id uuid not null references auth.users (id) on delete cascade,
  impact_statement text not null default '',
  default_split int not null default 50 check (default_split between 0 and 100),
  floors_on boolean not null default false,
  sustainability_floor int not null default 55 check (sustainability_floor between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index decisions_facilitator_id_idx on decisions (facilitator_id);

create table criteria (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references decisions (id) on delete cascade,
  category text not null check (category in ('impact', 'sustainability')),
  name text not null default '',
  lo_anchor text not null default '',
  hi_anchor text not null default '',
  weight int not null default 3 check (weight between 1 and 5),
  mode text not null default 'group' check (mode in ('group', 'facilitator')),
  facilitator_value int check (facilitator_value between 1 and 5),
  inverted boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now(),
  constraint facilitator_value_required check (
    mode = 'group' or facilitator_value is not null
  )
);
create index criteria_decision_id_idx on criteria (decision_id, position);

create table options (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references decisions (id) on delete cascade,
  name text not null default '',
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index options_decision_id_idx on options (decision_id, position);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references decisions (id) on delete cascade,
  join_code text not null unique,
  status text not null default 'open' check (status in ('open', 'revealed', 'closed')),
  created_at timestamptz not null default now(),
  revealed_at timestamptz,
  closed_at timestamptz
);

create table participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null default 'Participant',
  option_order uuid[] not null default '{}',
  submitted_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (session_id, user_id)
);
create index participants_session_id_idx on participants (session_id);

create table scores (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants (id) on delete cascade,
  criterion_id uuid not null references criteria (id) on delete cascade,
  option_id uuid not null references options (id) on delete cascade,
  value int check (value between 1 and 5),
  unsure boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (participant_id, criterion_id, option_id),
  constraint value_or_unsure check (value is not null or unsure)
);
create index scores_participant_id_idx on scores (participant_id);
create index scores_criterion_option_idx on scores (criterion_id, option_id);

-- ============================================================
-- updated_at trigger for decisions
-- ============================================================

create function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger decisions_set_updated_at
  before update on decisions
  for each row execute function set_updated_at();

-- Bumps the participant's last_seen_at whenever one of their scores
-- changes. This is the only signal the facilitator's live roster gets from
-- scoring activity — Realtime is subscribed to `participants`, never to
-- `scores`, so raw score values never cross the wire to the facilitator
-- pre-reveal (or at all, in fact: see the RLS policy on `scores`).
create function touch_participant_on_score() returns trigger
language plpgsql as $$
begin
  update participants set last_seen_at = now() where id = new.participant_id;
  return new;
end;
$$;

create trigger scores_touch_participant
  after insert or update on scores
  for each row execute function touch_participant_on_score();

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

alter table decisions enable row level security;
alter table criteria enable row level security;
alter table options enable row level security;
alter table sessions enable row level security;
alter table participants enable row level security;
alter table scores enable row level security;

-- Ownership/membership predicates used by the policies below, factored out
-- as SECURITY DEFINER functions so they bypass RLS internally. Without
-- this, policies on `participants` and `sessions` that each subquery the
-- other table would cause Postgres to recursively re-evaluate RLS on both
-- tables forever ("infinite recursion detected in policy for relation").
create function _is_decision_facilitator(p_decision_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from decisions where id = p_decision_id and facilitator_id = auth.uid());
$$;

create function _is_decision_participant(p_decision_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from participants p join sessions s on s.id = p.session_id
    where s.decision_id = p_decision_id and p.user_id = auth.uid()
  );
$$;

create function _is_session_facilitator(p_session_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from sessions s join decisions d on d.id = s.decision_id
    where s.id = p_session_id and d.facilitator_id = auth.uid()
  );
$$;

create function _is_session_participant(p_session_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from participants where session_id = p_session_id and user_id = auth.uid());
$$;

-- decisions: facilitator owns full CRUD on their own decisions; a
-- participant of any session on that decision may read it (impact
-- statement, default split, floor config — never facilitator-only data).
create policy "facilitator manages own decisions" on decisions
  for all
  using (facilitator_id = auth.uid())
  with check (facilitator_id = auth.uid());

create policy "participants read own decision" on decisions
  for select
  using (_is_decision_participant(id));

-- criteria / options: facilitator manages their own; participants of a
-- session for that decision may read (needed to render the scoring flow).
create policy "facilitator manages own criteria" on criteria
  for all
  using (_is_decision_facilitator(decision_id))
  with check (_is_decision_facilitator(decision_id));

create policy "participants read criteria" on criteria
  for select
  using (_is_decision_participant(decision_id));

create policy "facilitator manages own options" on options
  for all
  using (_is_decision_facilitator(decision_id))
  with check (_is_decision_facilitator(decision_id));

create policy "participants read options" on options
  for select
  using (_is_decision_participant(decision_id));

-- sessions: facilitator manages their own; participants may read the
-- session row they belong to (status/join_code display, not discovery —
-- discovery of a session by code happens only through resolve_join_code()).
create policy "facilitator manages own sessions" on sessions
  for all
  using (_is_decision_facilitator(decision_id))
  with check (_is_decision_facilitator(decision_id));

create policy "participants read own session" on sessions
  for select
  using (_is_session_participant(id));

-- participants: a user reads/updates only their own participant row.
-- Facilitators read the roster for sessions on decisions they own (names +
-- progress-relevant timestamps only — never scores, which live in a
-- separate, much more tightly locked-down table).
create policy "participant reads own row" on participants
  for select
  using (user_id = auth.uid());

create policy "participant updates own row" on participants
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "facilitator reads roster" on participants
  for select
  using (_is_session_facilitator(session_id));

-- scores: only the owning participant may read or write their own scores.
-- Deliberately no facilitator policy here at all — the facilitator (and the
-- room, pre-reveal) can only ever see aggregates, and only via the gated
-- get_decision_results() function below.
create policy "participant manages own scores" on scores
  for all
  using (exists (select 1 from participants p where p.id = scores.participant_id and p.user_id = auth.uid()))
  with check (exists (select 1 from participants p where p.id = scores.participant_id and p.user_id = auth.uid()));

-- ============================================================
-- RPCS
-- ============================================================

-- Generates a collision-free 6-character join code (excludes ambiguous
-- characters 0/O/1/I).
create function generate_join_code() returns text
language plpgsql as $$
declare
  alphabet text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  code text;
  exists_already boolean;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    select exists(select 1 from sessions where join_code = code) into exists_already;
    exit when not exists_already;
  end loop;
  return code;
end;
$$;

-- Facilitator-only: creates a new session for a decision they own and
-- returns its id + join code.
create function start_session(p_decision_id uuid)
returns table (id uuid, join_code text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_owner uuid;
  v_session sessions;
begin
  select facilitator_id into v_owner from decisions where decisions.id = p_decision_id;
  if v_owner is null or v_owner <> auth.uid() then
    raise exception 'not authorized';
  end if;

  insert into sessions (decision_id, join_code)
  values (p_decision_id, generate_join_code())
  returning * into v_session;

  return query select v_session.id, v_session.join_code;
end;
$$;

-- Public (any authenticated — including anonymous — user): resolves a join
-- code to a session, without granting general SELECT access to the
-- sessions table. Returns nothing for closed sessions.
create function resolve_join_code(p_join_code text)
returns table (session_id uuid, decision_id uuid, status text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  return query
    select s.id, s.decision_id, s.status
    from sessions s
    where upper(s.join_code) = upper(p_join_code)
      and s.status <> 'closed';
end;
$$;

-- Joins (or rejoins) the current auth.uid() as a participant of the session
-- for the given join code. Generates a randomized option order on first
-- join; preserves it (and existing scores) on rejoin.
create function join_session(p_join_code text, p_display_name text)
returns table (participant_id uuid, session_id uuid, decision_id uuid)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_session sessions;
  v_participant participants;
  v_option_order uuid[];
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  select * into v_session from sessions
    where upper(sessions.join_code) = upper(p_join_code) and sessions.status = 'open';
  if v_session.id is null then
    raise exception 'session not found or not open';
  end if;

  select array_agg(o.id order by random()) into v_option_order
    from options o where o.decision_id = v_session.decision_id;

  insert into participants (session_id, user_id, display_name, option_order)
  values (v_session.id, auth.uid(), coalesce(nullif(trim(p_display_name), ''), 'Participant'), coalesce(v_option_order, '{}'))
  on conflict (session_id, user_id)
  do update set display_name = excluded.display_name, last_seen_at = now()
  returning * into v_participant;

  return query select v_participant.id, v_session.id, v_session.decision_id;
end;
$$;

-- Marks the current participant as having submitted their scores.
create function submit_scores(p_participant_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update participants
    set submitted_at = now(), last_seen_at = now()
    where id = p_participant_id and user_id = auth.uid();
  if not found then
    raise exception 'not authorized';
  end if;
end;
$$;

-- Facilitator-only: live roster + coverage for a session. Returns
-- completion counts only — never score values.
create function get_session_progress(p_session_id uuid)
returns json
language plpgsql security definer set search_path = public as $$
declare
  v_decision_id uuid;
  v_owner uuid;
  v_total_criteria int;
  v_result json;
begin
  select s.decision_id into v_decision_id from sessions s where s.id = p_session_id;
  select d.facilitator_id into v_owner from decisions d where d.id = v_decision_id;
  if v_owner is null or v_owner <> auth.uid() then
    raise exception 'not authorized';
  end if;

  select count(*) into v_total_criteria from criteria where criteria.decision_id = v_decision_id;

  select json_build_object(
    'total_criteria', v_total_criteria,
    'participants', coalesce(json_agg(row), '[]'::json)
  ) into v_result
  from (
    select
      p.id,
      p.display_name,
      p.submitted_at,
      (
        select count(*) from criteria c
        where c.decision_id = v_decision_id
        and not exists (
          select 1 from options o
          where o.decision_id = v_decision_id
          and not exists (
            select 1 from scores sc
            where sc.participant_id = p.id and sc.criterion_id = c.id and sc.option_id = o.id
          )
        )
      ) as done_count
    from participants p
    where p.session_id = p_session_id
    order by p.created_at
  ) row;

  return v_result;
end;
$$;

-- Facilitator-only: gates the reveal of results to the room.
create function reveal_session(p_session_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
begin
  select d.facilitator_id into v_owner
    from sessions s join decisions d on d.id = s.decision_id
    where s.id = p_session_id;
  if v_owner is null or v_owner <> auth.uid() then
    raise exception 'not authorized';
  end if;

  update sessions set status = 'revealed', revealed_at = now() where id = p_session_id;
end;
$$;

-- Anyone (facilitator or a participant) may call this, but it only ever
-- returns data once the session has been revealed. This — not client-side
-- hiding — is the actual reveal gate: there is no other code path that
-- returns aggregated or raw scores.
create function get_decision_results(p_session_id uuid)
returns table (
  option_id uuid,
  name text,
  impact_mean numeric,
  sustain_mean numeric,
  alignment numeric,
  below_floor boolean,
  participant_count int
)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_decision decisions;
  v_status text;
begin
  select d.* into v_decision
    from sessions s join decisions d on d.id = s.decision_id
    where s.id = p_session_id;
  select s.status into v_status from sessions s where s.id = p_session_id;

  if v_status is null or v_status <> 'revealed' then
    return; -- empty result set: nothing is available pre-reveal.
  end if;

  return query
  with effective as (
    select
      sc.option_id,
      p.id as participant_id,
      c.category,
      c.weight,
      case when c.inverted then 6 - sc.value else sc.value end as value
    from scores sc
    join criteria c on c.id = sc.criterion_id
    join participants p on p.id = sc.participant_id
    where c.decision_id = v_decision.id and not sc.unsure and sc.value is not null
  ),
  per_participant_option as (
    select
      option_id,
      participant_id,
      sum(weight * value) filter (where category = 'impact') / nullif(sum(weight) filter (where category = 'impact'), 0) as impact_p,
      sum(weight * value) filter (where category = 'sustainability') / nullif(sum(weight) filter (where category = 'sustainability'), 0) as sustain_p
    from effective
    group by option_id, participant_id
  ),
  per_participant_combined as (
    select
      option_id,
      participant_id,
      -- normalize 1-5 -> 0-100 before blending, matching the 0-100 split/floor scale
      ((impact_p - 1) / 4.0 * 100) as impact_pct,
      ((sustain_p - 1) / 4.0 * 100) as sustain_pct,
      (v_decision.default_split / 100.0) * ((impact_p - 1) / 4.0 * 100)
        + (1 - v_decision.default_split / 100.0) * ((sustain_p - 1) / 4.0 * 100) as combined_pct
    from per_participant_option
    where impact_p is not null and sustain_p is not null
  )
  select
    o.id as option_id,
    o.name,
    round(avg(ppc.impact_pct)::numeric, 1) as impact_mean,
    round(avg(ppc.sustain_pct)::numeric, 1) as sustain_mean,
    round(greatest(0, 1 - coalesce(stddev_pop(ppc.combined_pct), 0) / 50)::numeric, 3) as alignment,
    coalesce(v_decision.floors_on and avg(ppc.sustain_pct) < v_decision.sustainability_floor, false) as below_floor,
    count(ppc.participant_id)::int as participant_count
  from options o
  left join per_participant_combined ppc on ppc.option_id = o.id
  where o.decision_id = v_decision.id
  group by o.id, o.name, o.position
  order by o.position;
end;
$$;

grant execute on function start_session(uuid) to authenticated;
grant execute on function resolve_join_code(text) to authenticated, anon;
grant execute on function join_session(text, text) to authenticated;
grant execute on function submit_scores(uuid) to authenticated;
grant execute on function get_session_progress(uuid) to authenticated;
grant execute on function reveal_session(uuid) to authenticated;
grant execute on function get_decision_results(uuid) to authenticated, anon;

-- ============================================================
-- REALTIME
-- ============================================================

-- Facilitators subscribe to this to drive the live Session roster. RLS
-- ("facilitator reads roster" / "participant reads own row") governs what
-- each subscriber actually receives.
alter publication supabase_realtime add table participants;
