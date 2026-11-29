-- =====================================================================
-- 094: THE CLUB PHOTO (Nov 27 2026)
-- =====================================================================
-- Coach Yinka: club pictures in the app, yes; "for the club photos you
-- need to use a group photo".
--
-- A club's captain sets one photo of the whole club, changes it, or takes
-- it off. It leads the club's card on the Clubs tab and the club's page,
-- in place of this week's newest training photo or the crest's colour.
--
-- WHO SEES IT: the club's own members and the coaches. The file sits in
-- the private tracker-posts bucket (069) under the club's own folder,
-- clubs/<club id>/photo-<photo id>.jpg, and is only ever handed out as a
-- short signed link by our server (lib/elite/club-photo-server.ts), the
-- way profile photos and training photos are. No storage policy is added:
-- a player can neither read nor write the folder (the only player policy
-- on the bucket lets a player write a take into the player's OWN folder,
-- 078), and the coaches already read the whole bucket (069).
--
-- 1) elite_tracker_clubs.photo_path: where the club's photo is, or null.
--    Held to the club's own folder by a check, as 081 holds a profile
--    photo to the account's own folder.
--
-- 2) elite_club_photo_reports: a club photo reported by a member of that
--    club who is not its captain. One row per member and PHOTO (the path
--    is part of the key), so a new photo can be reported again by someone
--    who reported the last one. It waits in the coach queue at /coach/free
--    until a coach removes the photo or says no action; when the captain
--    replaces or removes the photo first, or the club ends, its open
--    reports close as 'replaced'. elite_club_reports (069) could not carry it: its action
--    is held to ('renamed', 'archived', 'none') and it has one row per
--    club and reporter, and this file drops nothing.
--
-- Written by the server only (service role). Row security is on; the only
-- policy is a coach read, as on the neighbouring tables (083, 087).
--
-- Additive. Nothing is dropped, no policy is changed, no existing row
-- changes. Safe to run twice. Each statement can be run on its own.
-- UNTIL THIS IS APPLIED no club has a photo, the app shows no "Club
-- photo" row, and every club looks exactly as it does today.
-- NOT APPLIED until Coach Yinka's word.
-- =====================================================================

set lock_timeout = '8s';

alter table public.elite_tracker_clubs
  add column if not exists photo_path text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'elite_tracker_clubs_photo_path_check') then
    alter table public.elite_tracker_clubs
      add constraint elite_tracker_clubs_photo_path_check
      check (photo_path is null or (
        photo_path ~ '^clubs/[0-9a-f-]{36}/photo-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
        and split_part(photo_path, '/', 2) = id::text
      ));
  end if;
end $$;

create table if not exists public.elite_club_photo_reports (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references public.elite_tracker_clubs(id) on delete cascade,
  photo_path  text not null,
  reporter_id uuid not null references public.elite_trackers(profile_id) on delete cascade,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.elite_profiles(id) on delete set null,
  action      text check (action is null or action in ('removed', 'none', 'replaced')),
  unique (club_id, reporter_id, photo_path)
);

create index if not exists elite_club_photo_reports_open_idx
  on public.elite_club_photo_reports (club_id)
  where resolved_at is null;

alter table public.elite_club_photo_reports enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
      and tablename = 'elite_club_photo_reports' and policyname = 'elite_club_photo_reports_coach_read') then
    create policy elite_club_photo_reports_coach_read on public.elite_club_photo_reports
      for select using (public.elite_is_coach());
  end if;
end $$;
