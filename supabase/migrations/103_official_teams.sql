-- =====================================================================
-- 103: CLUB ORGANIZATIONS, TEAMS AND THE COACH'S PINNED MESSAGE (Dec 7 2026)
-- =====================================================================
-- Coach Yinka: "it should be the club director giving the coaches an option
-- to make teams, and they must make the team with an organization code,
-- once two teams are made on an organization code, the teams can compete
-- for average training a week per player. then the club always can easily
-- send the link to the other coaches and say join in on this".
--
--   elite_orgs            a real club (an organization). Any free account
--                         starts one and is its DIRECTOR; it gets a code
--                         the director sends to the club's coaches. It
--                         works the moment it is made. Strive staff
--                         VERIFYING it (/coach/free) adds the verified mark
--                         and attaches its partner code (affiliate_code,
--                         099): only then is a player who joins one of its
--                         teams given 10% off Strive Pro, and the club paid
--                         for each paid month. Before that: no mark, no money.
--   elite_tracker_clubs   + club_type 'crew' (default: every club that
--                         exists stays a crew, exactly as it is) or 'team';
--                         + org_id (a team ALWAYS has one, a check holds it)
--                         + age_group. A team is made with its org's code by
--                         a coach (or the director), who is its coach in
--                         elite_club_coaches (102) and NOT a member: never in
--                         its race, matchup or roster. It has no captain.
--   elite_team_messages   the coach's pinned message for one week: any text
--                         up to 280 letters and an optional target. One a
--                         team a week; posting again replaces it. notified_at
--                         is the claim for the one notification it sends.
--   elite_team_message_reports  a member reporting a pinned message; the
--                         staff queue on /coach/free.
--
-- The join guard (071, 098) is replaced in place: the 3-clubs-a-player
-- rule now counts CREWS only, and a player is on ONE team at most
-- ('team_too_many'). The lock, the ban check and 30 a club are unchanged.
--
-- Row security is on for every new table with one read policy for Strive
-- staff; no write policy: only our server writes (the service client).
--
-- Additive. Nothing is dropped, no policy changed, no existing row changes
-- (club_type defaults to 'crew'). Safe to run twice; each statement can be
-- run on its own, in order.
-- UNTIL THIS IS APPLIED (lib/elite/official-teams-db.ts fails closed):
-- nobody is offered a club organization or a team, the Clubs tab shows
-- only crews, no pinned message exists, and nothing else changes.
-- NOT APPLIED until Coach Yinka's word.
-- =====================================================================

create table if not exists public.elite_orgs (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (char_length(name) between 1 and 40),
  code                text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  director_profile_id uuid references public.elite_profiles(id) on delete set null,
  crest_path          text check (crest_path is null or crest_path ~ '^orgs/[0-9a-f-]{36}/crest-[0-9a-f-]{36}\.jpg$'),
  verified_at         timestamptz,
  verified_by         uuid references public.elite_profiles(id) on delete set null,
  affiliate_code      text unique references public.elite_affiliates(code) on delete set null,
  created_by          uuid references public.elite_profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  archived_at         timestamptz
);

create index if not exists elite_orgs_director_idx on public.elite_orgs (director_profile_id);

alter table public.elite_orgs enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_orgs' and policyname = 'elite_orgs_coach_read') then
    create policy elite_orgs_coach_read on public.elite_orgs for select using (public.elite_is_coach());
  end if;
end $$;

alter table public.elite_tracker_clubs add column if not exists club_type text not null default 'crew';
alter table public.elite_tracker_clubs add column if not exists org_id uuid references public.elite_orgs(id) on delete restrict;
alter table public.elite_tracker_clubs add column if not exists age_group text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'elite_tracker_clubs_club_type_check') then
    alter table public.elite_tracker_clubs add constraint elite_tracker_clubs_club_type_check
      check (club_type in ('crew', 'team'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'elite_tracker_clubs_team_org_check') then
    alter table public.elite_tracker_clubs add constraint elite_tracker_clubs_team_org_check
      check (club_type = 'crew' or org_id is not null);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'elite_tracker_clubs_age_group_check') then
    alter table public.elite_tracker_clubs add constraint elite_tracker_clubs_age_group_check
      check (age_group is null or char_length(age_group) between 1 and 20);
  end if;
end $$;

create index if not exists elite_tracker_clubs_org_idx on public.elite_tracker_clubs (org_id);

create table if not exists public.elite_team_messages (
  id             uuid primary key default gen_random_uuid(),
  team_id        uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  week_monday    date not null,
  body           text not null check (char_length(body) between 1 and 280),
  target_minutes integer check (target_minutes is null or target_minutes between 1 and 100000),
  posted_by      uuid references public.elite_profiles(id) on delete set null,
  posted_at      timestamptz not null default now(),
  notified_at    timestamptz,
  removed_at     timestamptz,
  unique (team_id, week_monday)
);

alter table public.elite_team_messages enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_team_messages' and policyname = 'elite_team_messages_coach_read') then
    create policy elite_team_messages_coach_read on public.elite_team_messages for select using (public.elite_is_coach());
  end if;
end $$;

create table if not exists public.elite_team_message_reports (
  message_id  uuid not null references public.elite_team_messages(id) on delete cascade,
  reporter_id uuid not null references public.elite_profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  closed_at   timestamptz,
  primary key (message_id, reporter_id)
);

alter table public.elite_team_message_reports enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_team_message_reports' and policyname = 'elite_team_message_reports_coach_read') then
    create policy elite_team_message_reports_coach_read on public.elite_team_message_reports for select using (public.elite_is_coach());
  end if;
end $$;

-- The join guard: 3 crews a player, 1 team a player, 30 a club.
create or replace function public.elite_tracker_club_join_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  joining_type text;
begin
  perform pg_advisory_xact_lock(hashtext('club:' || new.club_id::text));
  perform pg_advisory_xact_lock(hashtext('player-clubs:' || new.profile_id::text));
  if exists (select 1 from public.elite_tracker_club_bans
             where club_id = new.club_id and profile_id = new.profile_id) then
    raise exception 'club_removed';
  end if;
  select club_type into joining_type from public.elite_tracker_clubs where id = new.club_id;
  if coalesce(joining_type, 'crew') = 'team' then
    if exists (select 1 from public.elite_tracker_club_members m
               join public.elite_tracker_clubs c on c.id = m.club_id
               where m.profile_id = new.profile_id and c.club_type = 'team') then
      raise exception 'team_too_many';
    end if;
  else
    if (select count(*) from public.elite_tracker_club_members m
        join public.elite_tracker_clubs c on c.id = m.club_id
        where m.profile_id = new.profile_id and c.club_type = 'crew') >= 3 then
      raise exception 'club_too_many';
    end if;
  end if;
  if (select count(*) from public.elite_tracker_club_members where club_id = new.club_id) >= 30 then
    raise exception 'club_full';
  end if;
  return new;
end $$;

comment on table public.elite_orgs is
  'Club organizations (Dec 7 2026): a real club, started by its director in the app. Its code lets its coaches make teams. Verified by Strive staff before it is marked verified or earns. Written only by the server.';
comment on table public.elite_team_messages is
  'A team coach''s pinned message for one week (Dec 7 2026). One a team a week; notified_at claims its one notification. Written only by the server.';
