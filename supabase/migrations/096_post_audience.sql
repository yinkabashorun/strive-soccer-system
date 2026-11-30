-- =====================================================================
-- 096: WHO SEES A POST (Nov 30 2026)
-- =====================================================================
-- Coach Yinka: two feeds on the Friends tab, Friends and Clubs, like
-- TikTok's Following and For You; joining a club no longer makes friends;
-- and on the post screen one row, "Who sees it", with three choices:
--
--   all      Friends and clubs (the default)
--   friends  Friends only
--   clubs    Clubs only
--
-- Stored on the post. The rule that reads it is one function,
-- lib/elite/tracker.ts mayViewPhoto: a friend sees a post that is for
-- friends (all, friends); a clubmate (a current member of a club the
-- poster is in, no block between the two) sees a post that is for clubs
-- (all, clubs); the poster and the coaches always. Only the photo's reach
-- changes: the time still counts on the friends board, a club's week and
-- the matchup exactly as before.
--
-- ADDITIVE ONLY. One column with a default, so every post already written
-- reads as 'all', exactly what it was before (friends saw it), and no row
-- is changed by hand. Nothing is dropped. No policy changes: the training
-- logs are read and written only by our server (069).
alter table public.elite_training_logs
  add column if not exists audience text not null default 'all';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'elite_training_logs_audience_check'
  ) then
    alter table public.elite_training_logs
      add constraint elite_training_logs_audience_check check (audience in ('all', 'friends', 'clubs'));
  end if;
end $$;
