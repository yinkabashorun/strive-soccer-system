-- =====================================================================
-- 114: THE WEEKLY CLUB RACE AND LEAGUES (Dec 25 2026)
-- =====================================================================
-- Coach Yinka, after Clash Royale's clan River Race: a weekly RACE of 5
-- clubs with LEAGUES clubs climb or drop through, and club rankings. It
-- replaces the one-on-one weekly matchup (083) for every week drawn after
-- this is applied. 083's rows stay as history; nothing of them is changed.
--
-- 1) elite_tracker_clubs.league: the club's league, 1 Bronze, 2 Silver,
--    3 Gold, 4 Diamond, 5 Champion. Every club, new or old, starts in
--    Bronze. Written by the server only, once per decided race.
--
-- 2) elite_club_races: one row a race, a race being up to 5 clubs of one
--    group (a crew pool, or the teams of one organization, 103) drawn on a
--    week's Monday. id is made by the server from the week, the group and
--    the seed club, so a second run of the draw makes the same ids.
--
-- 3) elite_club_race_entries: one row a club a week (the key is
--    (week_monday, club_id): a club is in one race a week). Like 083's
--    matchup rows:
--      roster      the club's players WHEN THE RACE WAS DRAWN; only they
--                  count, so a player who joins mid-week counts from the
--                  next Monday
--      league      the club's league during this race
--      aura        its club aura (the average of its players' aura levels)
--                  when drawn
--      minutes, players, place, move, decided_at
--                  written once, after Sunday ends in New York, never
--                  worked out again (the server's update only lands on a
--                  row with no decided_at). move: 1 up a league, 0 stays,
--                  -1 down.
--
-- Written by the server only (service role, from the hourly run). Row
-- security is on; the only policy on each table is a coach read. Nobody
-- writes directly.
--
-- Safe to run twice. No DROP. Additive only: no existing row changes.
-- UNTIL THIS IS APPLIED nothing changes: the app keeps the one-on-one
-- matchup (lib/elite/club-race-server.ts falls back to
-- club-matchups-server.ts). APPLIED TO PROD Dec 25 2026 on his word.
-- =====================================================================

set lock_timeout = '8s';

alter table public.elite_tracker_clubs
  add column if not exists league smallint not null default 1;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'elite_tracker_clubs_league_check') then
    alter table public.elite_tracker_clubs
      add constraint elite_tracker_clubs_league_check check (league between 1 and 5);
  end if;
end $$;

create table if not exists public.elite_club_races (
  id          text primary key,
  week_monday date not null,
  group_key   text not null default '',
  league      smallint not null check (league between 1 and 5),
  created_at  timestamptz not null default now(),
  check (extract(isodow from week_monday) = 1),
  check (char_length(id) between 1 and 200)
);

create index if not exists elite_club_races_week_idx
  on public.elite_club_races (week_monday);

create table if not exists public.elite_club_race_entries (
  week_monday date not null,
  club_id     uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  race_id     text not null references public.elite_club_races(id) on delete cascade,
  league      smallint not null check (league between 1 and 5),
  roster      uuid[] not null default '{}',
  aura        numeric(4, 1) check (aura is null or aura >= 0),
  minutes     integer check (minutes is null or minutes >= 0),
  players     smallint check (players is null or players >= 0),
  place       smallint check (place is null or place between 1 and 5),
  move        smallint check (move is null or move in (-1, 0, 1)),
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  primary key (week_monday, club_id),
  check (extract(isodow from week_monday) = 1),
  -- a result is stored whole, or not at all
  check ((decided_at is null) = (place is null)),
  check ((decided_at is null) = (move is null)),
  check ((decided_at is null) = (minutes is null)),
  check ((decided_at is null) = (players is null))
);

-- the races waiting to be decided, for the hourly run
create index if not exists elite_club_race_entries_open_idx
  on public.elite_club_race_entries (week_monday)
  where decided_at is null;

-- a race's own entries
create index if not exists elite_club_race_entries_race_idx
  on public.elite_club_race_entries (race_id);

-- a club's own entries, newest first (its page and its record)
create index if not exists elite_club_race_entries_club_idx
  on public.elite_club_race_entries (club_id, week_monday desc);

alter table public.elite_club_races enable row level security;
alter table public.elite_club_race_entries enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_club_races' and policyname = 'elite_club_races_coach_read') then
    create policy elite_club_races_coach_read on public.elite_club_races
      for select using (public.elite_is_coach());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_club_race_entries' and policyname = 'elite_club_race_entries_coach_read') then
    create policy elite_club_race_entries_coach_read on public.elite_club_race_entries
      for select using (public.elite_is_coach());
  end if;
end $$;
