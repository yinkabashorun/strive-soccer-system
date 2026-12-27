-- =====================================================================
-- 117: COACH-ASSIGNED DRILLS FOR A TEAM (Dec 27 2026)
-- =====================================================================
-- Coach Yinka: "Coaches can assign drills from the drill bank or they can
-- record their own. They can see who is training the most." Step 1: drills
-- from the drill bank (lib/elite/team-drills.ts has the rules and words).
--
--   elite_team_drills       one row per drill a team's coach (102) or its
--                           club director (103) picked for one week
--                           (week_monday, New York). OFFICIAL TEAMS ONLY:
--                           the server never writes one for a crew. At most
--                           8 a team a week, held by the server. A drill
--                           taken off keeps its row (removed_at), so who
--                           finished it is never lost.
--   elite_team_drill_done   one row per player and drill finished, with the
--                           drill's real seconds (the drill clock, capped
--                           like a session's). A second Done changes
--                           nothing (the primary key).
--
-- Finishing every drill of a week puts the minutes on the player's week
-- ONCE, as an ordinary timed entry in elite_training_logs (proof 'session',
-- a stable id per player, team and week): no new column there.
--
-- Row security is on for both tables with one read policy for Strive
-- staff; no write policy: only our server writes (the service client).
--
-- Additive. Nothing is dropped, no policy changed, no existing row changes.
-- Safe to run twice; each statement can be run on its own, in order.
-- UNTIL THIS IS APPLIED (lib/elite/team-drills-server.ts fails closed):
-- no coach is offered team drills, no player sees a "From Coach" card, and
-- nothing else changes.
-- NOT APPLIED until Coach Yinka's word.
-- =====================================================================

create table if not exists public.elite_team_drills (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  week_monday date not null,
  drill_id    uuid not null references public.elite_drills(id) on delete cascade,
  sort        integer not null default 0 check (sort between 0 and 100),
  assigned_by uuid references public.elite_profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  removed_at  timestamptz,
  unique (team_id, week_monday, drill_id)
);

create index if not exists elite_team_drills_week_idx on public.elite_team_drills (team_id, week_monday);

alter table public.elite_team_drills enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_team_drills' and policyname = 'elite_team_drills_coach_read') then
    create policy elite_team_drills_coach_read on public.elite_team_drills for select using (public.elite_is_coach());
  end if;
end $$;

create table if not exists public.elite_team_drill_done (
  team_drill_id  uuid not null references public.elite_team_drills(id) on delete cascade,
  profile_id     uuid not null references public.elite_profiles(id) on delete cascade,
  done_at        timestamptz not null default now(),
  actual_seconds integer check (actual_seconds is null or actual_seconds between 0 and 86400),
  primary key (team_drill_id, profile_id)
);

create index if not exists elite_team_drill_done_profile_idx on public.elite_team_drill_done (profile_id);

alter table public.elite_team_drill_done enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_team_drill_done' and policyname = 'elite_team_drill_done_coach_read') then
    create policy elite_team_drill_done_coach_read on public.elite_team_drill_done for select using (public.elite_is_coach());
  end if;
end $$;

-- A kid account (116) is never on a team: elite_kid_social_guard already
-- refuses a kid as a club member, so a kid can never reach a team's drills.

comment on table public.elite_team_drills is
  'Team drills (Dec 27 2026): drills a team''s coach or club director picked from the drill bank for one week. Official teams only. 8 a week at most (server). Written only by the server.';
comment on table public.elite_team_drill_done is
  'Team drills finished (Dec 27 2026): one row per player and drill, with the real seconds. Written only by the server.';
