-- =====================================================================
-- 102: CLUB COACHES, THE COACH VIEW (Dec 7 2026)
-- =====================================================================
-- Coach Yinka: "build the coach view". Strive signs partner deals with
-- youth clubs and high schools; a real club's coach sees which of the
-- club's players train on their own and how much.
--
-- A club coach is an ordinary signed-in account (a free account in the
-- app, like anyone), listed here against one club by STRIVE STAFF only
-- (/coach/free, Club coaches). A club's captain can never add one: partner
-- deals are made by Strive. Being a club coach:
--   - does NOT make the account a member of the club (no row in
--     elite_tracker_club_members), so the coach is never in the club's
--     race, its matchup, its roster or its photos;
--   - shows the coach, for that club only, each member's TIMED training
--     (sessions, minutes) for this week or the last 4 weeks and the last
--     day each trained (lib/elite/club-coaches.ts). Never a training
--     photo, a post, a note or props;
--   - gives no other access anywhere.
-- At most 5 coaches a club (CLUB_COACHES_MAX in lib/elite/club-coaches.ts;
-- the server holds it, staff are the only writers).
--
-- Only our server writes here (the service client). Row security is on
-- with one read policy for Strive staff, like the other free-app tables;
-- no write policy, so a phone or a browser can never write a row.
--
-- Additive. Nothing is dropped, no policy is changed, no existing row
-- changes. Safe to run twice. Each statement can be run on its own.
-- UNTIL THIS IS APPLIED nobody is a club coach (lib/elite/club-coaches-server.ts
-- fails closed): no coach view is shown or served, the Club coaches card
-- says it is not switched on, and no club page tells its players a coach
-- sees its training.
-- NOT APPLIED until Coach Yinka's word.
-- =====================================================================

create table if not exists public.elite_club_coaches (
  club_id    uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  profile_id uuid not null references public.elite_profiles(id) on delete cascade,
  added_by   uuid references public.elite_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (club_id, profile_id)
);

-- the clubs one account coaches (the Clubs tab asks this on every open)
create index if not exists elite_club_coaches_profile_idx
  on public.elite_club_coaches (profile_id);

alter table public.elite_club_coaches enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_club_coaches' and policyname = 'elite_club_coaches_coach_read') then
    create policy elite_club_coaches_coach_read on public.elite_club_coaches
      for select using (public.elite_is_coach());
  end if;
end $$;

comment on table public.elite_club_coaches is
  'Club coaches (Dec 7 2026): an account Strive staff added to one club. It sees that club''s members'' timed training time, sessions and last day trained, never photos or posts. Not a member of the club. 5 a club at most. Written only by the server.';
