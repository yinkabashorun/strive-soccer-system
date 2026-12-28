-- =====================================================================
-- 120: CREW INVITES (Dec 28 2026)
-- =====================================================================
-- Coach Yinka: "make it 100x more aesthetic and Instagram level and
-- simple, less friction to invite people to your crew." His calls:
--   * ANY crew member can invite their ACCEPTED FRIENDS.
--   * An invited friend joins with ONE TAP, no captain approval.
--   * Strangers with a code or link still ask the captain (073).
--   * Crews only: an official team (103) never takes an invite.
--
--   elite_club_invites   one row per crew and invited player: who invited
--                        them and when, and when they joined from it. The
--                        unique (club_id, invitee) is the claim: a second
--                        invite to the same player for the same crew writes
--                        nothing and sends no second push.
--
-- Joining from an invite goes through the server's joinClub, so the caps
-- (3 crews a player, 30 a crew), a captain's removal (071) and the kid
-- guard (116) all hold. lib/elite/crew-invite.ts has the rules and words,
-- lib/elite/crew-invite-server.ts the reads and writes.
--
-- Row security is on with one read policy for Strive staff; no write
-- policy: only our server writes (the service client).
--
-- Additive. Nothing is dropped, no policy changed, no existing row changes.
-- Safe to run twice; each statement can be run on its own, in order.
-- UNTIL THIS IS APPLIED (crew-invite-server.ts fails closed): nobody is
-- offered "Your friends" on the invite screen, no invite push is sent,
-- and a crew's link asks the captain exactly as before.
-- NOT APPLIED until Coach Yinka's word.
-- =====================================================================

create table if not exists public.elite_club_invites (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  inviter     uuid not null references public.elite_profiles(id) on delete cascade,
  invitee     uuid not null references public.elite_profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  accepted_at timestamptz,
  check (inviter <> invitee),
  unique (club_id, invitee)
);

create index if not exists elite_club_invites_invitee_idx on public.elite_club_invites (invitee, created_at desc);

alter table public.elite_club_invites enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_club_invites' and policyname = 'elite_club_invites_coach_read') then
    create policy elite_club_invites_coach_read on public.elite_club_invites for select using (public.elite_is_coach());
  end if;
end $$;
