-- =====================================================================
-- 100: THE CLUB BACKDROP (Dec 5 2026)
-- =====================================================================
-- Coach Yinka: "the emphasis should be on your clubs profile pic / logo
-- and the backdrop should just be black and match the app. where they
-- have the option to put a backdrop image as well easily. remember. the
-- club experience needs to be premium, this is where we get all our
-- clients".
--
-- A club now has two images, both set by its captain:
--   photo_path      (094) the club's logo, drawn round in its crest
--   backdrop_path   (this) a wide image behind the top of the club's page
--                   and its card on the Clubs tab. Without one the
--                   backdrop is black.
--
-- The backdrop follows every rule of the logo (lib/elite/club-photo.ts):
-- the captain sets it, the club's members and the coaches are sent it as
-- a short signed link, a member can report the club's images, a coach can
-- remove them, and a club that ends loses both files. It sits in the same
-- private bucket under the club's own folder,
-- clubs/<club id>/backdrop-<image id>.jpg, held there by a check the way
-- 094 holds the logo. Reports reuse elite_club_photo_reports (094): its
-- photo_path is the path of whichever image was reported.
--
-- Additive. Nothing is dropped, no policy is changed, no existing row
-- changes. Safe to run twice. Each statement can be run on its own.
-- UNTIL THIS IS APPLIED the server cannot keep a backdrop, the app does
-- not offer one, and every club's backdrop is black.
-- NOT APPLIED until Coach Yinka's word.
-- =====================================================================

set lock_timeout = '8s';

alter table public.elite_tracker_clubs
  add column if not exists backdrop_path text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'elite_tracker_clubs_backdrop_path_check') then
    alter table public.elite_tracker_clubs
      add constraint elite_tracker_clubs_backdrop_path_check
      check (backdrop_path is null or (
        backdrop_path ~ '^clubs/[0-9a-f-]{36}/backdrop-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
        and split_part(backdrop_path, '/', 2) = id::text
      ));
  end if;
end $$;
