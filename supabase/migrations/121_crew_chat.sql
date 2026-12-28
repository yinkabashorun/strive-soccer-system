-- =====================================================================
-- 121: THE CREW HOME AND THE CREW CHAT (Dec 28 2026)
-- =====================================================================
-- Coach Yinka: the Crews tab "should be like a home / sanctuary", with the
-- emphasis on YOUR crew, made a group chat, "more cool / sticky"; and
-- "internal notifications on who is training the most in the crew appear
-- in the chat like live updates on who's beating who and running the gc".
--
-- Crews only (elite_tracker_clubs that are not a team of an organization;
-- the server checks). Members only. Kid accounts are never on a crew (the
-- 116 guard), and every route is outside kid mode's list.
--
--   elite_crew_messages          a message a member wrote (1 to 300
--                                characters, the word filter on the server);
--                                the writer deletes their own, a coach
--                                removes one from the queue (removed_at)
--   elite_crew_message_props     props on a message, one a player
--   elite_crew_message_reports   a reported message, hidden from the
--                                reporter at once, waiting for a coach
--   elite_crew_goals             the captain's goal for one week, in
--                                minutes; a new Monday starts with none
--   elite_crew_events            what Strive says in the chat (live
--                                updates) and the roll calls, each ONCE by
--                                its key; live updates hold a slot of the
--                                day (1 to 6), so two servers can never
--                                post a seventh
--   elite_crew_race_marks        where a crew stood in its race the last
--                                time the hourly job looked (to say when a
--                                crew passes or is passed)
--   elite_crew_reads             when a member last opened the chat (the
--                                dot on the Crews tab)
--   elite_crew_push_claims       one message push per crew per hour
--
-- Written only by our server with the service client: row security on,
-- one coach-read policy each, no player policies. Additive, no DROP, no
-- existing row changes. UNTIL THIS IS APPLIED the crew home shows its top
-- and people, the chat says it isn't switched on yet, and nothing is
-- written (lib/elite/crew-chat-server.ts fails soft).

create table if not exists public.elite_crew_messages (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  profile_id  uuid not null references public.elite_profiles(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 300),
  created_at  timestamptz not null default now(),
  removed_at  timestamptz,
  removed_by  uuid references public.elite_profiles(id) on delete set null
);

create index if not exists elite_crew_messages_club_idx
  on public.elite_crew_messages (club_id, created_at desc);

create index if not exists elite_crew_messages_author_idx
  on public.elite_crew_messages (profile_id, created_at);

alter table public.elite_crew_messages enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_crew_messages' and policyname = 'elite_crew_messages_coach_read') then
    create policy elite_crew_messages_coach_read on public.elite_crew_messages
      for select using (public.elite_is_coach());
  end if;
end $$;

create table if not exists public.elite_crew_message_props (
  message_id  uuid not null references public.elite_crew_messages(id) on delete cascade,
  profile_id  uuid not null references public.elite_profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (message_id, profile_id)
);

alter table public.elite_crew_message_props enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_crew_message_props' and policyname = 'elite_crew_message_props_coach_read') then
    create policy elite_crew_message_props_coach_read on public.elite_crew_message_props
      for select using (public.elite_is_coach());
  end if;
end $$;

create table if not exists public.elite_crew_message_reports (
  id          uuid primary key default gen_random_uuid(),
  message_id  uuid not null references public.elite_crew_messages(id) on delete cascade,
  reporter_id uuid not null references public.elite_profiles(id) on delete cascade,
  reason      text not null,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.elite_profiles(id) on delete set null,
  action      text check (action is null or action in ('removed', 'none')),
  unique (message_id, reporter_id)
);

create index if not exists elite_crew_message_reports_open_idx
  on public.elite_crew_message_reports (created_at)
  where resolved_at is null;

create index if not exists elite_crew_message_reports_reporter_idx
  on public.elite_crew_message_reports (reporter_id);

alter table public.elite_crew_message_reports enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_crew_message_reports' and policyname = 'elite_crew_message_reports_coach_read') then
    create policy elite_crew_message_reports_coach_read on public.elite_crew_message_reports
      for select using (public.elite_is_coach());
  end if;
end $$;

create table if not exists public.elite_crew_goals (
  club_id     uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  week_monday date not null,
  minutes     integer not null check (minutes between 60 and 6000),
  set_by      uuid references public.elite_profiles(id) on delete set null,
  set_at      timestamptz not null default now(),
  primary key (club_id, week_monday)
);

alter table public.elite_crew_goals enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_crew_goals' and policyname = 'elite_crew_goals_coach_read') then
    create policy elite_crew_goals_coach_read on public.elite_crew_goals
      for select using (public.elite_is_coach());
  end if;
end $$;

create table if not exists public.elite_crew_events (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  -- once per key, ever: "lead:<monday>:<player>", "roll:<day>:<player>" ...
  key         text not null check (char_length(key) between 1 and 160),
  kind        text not null check (kind in ('lead', 'pass', 'race', 'goal', 'champs', 'roll_call')),
  ny_date     date not null,
  -- a live update's place in the day (1 to 6); a roll call has none
  slot        smallint check (slot is null or slot between 1 and 6),
  line        text check (line is null or char_length(line) <= 200),
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  unique (club_id, key)
);

create unique index if not exists elite_crew_events_slot_idx
  on public.elite_crew_events (club_id, ny_date, slot)
  where slot is not null;

create index if not exists elite_crew_events_club_idx
  on public.elite_crew_events (club_id, created_at desc);

alter table public.elite_crew_events enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_crew_events' and policyname = 'elite_crew_events_coach_read') then
    create policy elite_crew_events_coach_read on public.elite_crew_events
      for select using (public.elite_is_coach());
  end if;
end $$;

create table if not exists public.elite_crew_race_marks (
  club_id     uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  week_monday date not null,
  place       smallint not null,
  ahead_id    uuid,
  updated_at  timestamptz not null default now(),
  primary key (club_id, week_monday)
);

alter table public.elite_crew_race_marks enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_crew_race_marks' and policyname = 'elite_crew_race_marks_coach_read') then
    create policy elite_crew_race_marks_coach_read on public.elite_crew_race_marks
      for select using (public.elite_is_coach());
  end if;
end $$;

create table if not exists public.elite_crew_reads (
  club_id     uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  profile_id  uuid not null references public.elite_profiles(id) on delete cascade,
  read_at     timestamptz not null default now(),
  primary key (club_id, profile_id)
);

alter table public.elite_crew_reads enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_crew_reads' and policyname = 'elite_crew_reads_coach_read') then
    create policy elite_crew_reads_coach_read on public.elite_crew_reads
      for select using (public.elite_is_coach());
  end if;
end $$;

create table if not exists public.elite_crew_push_claims (
  club_id     uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  -- the UTC hour, "2026-12-28T19"
  hour_key    text not null check (hour_key ~ '^\d{4}-\d{2}-\d{2}T\d{2}$'),
  created_at  timestamptz not null default now(),
  primary key (club_id, hour_key)
);

alter table public.elite_crew_push_claims enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_crew_push_claims' and policyname = 'elite_crew_push_claims_coach_read') then
    create policy elite_crew_push_claims_coach_read on public.elite_crew_push_claims
      for select using (public.elite_is_coach());
  end if;
end $$;
