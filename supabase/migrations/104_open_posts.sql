-- =====================================================================
-- 104: OPEN POSTS AND THE PRIVATE ACCOUNT (Dec 10 2026)
-- =====================================================================
-- Coach Yinka: "you should be able to see profiles before even adding them,
-- and it needs to be easier to search ... feel more like Instagram and
-- open"; his pick: open, with a private switch, everyone starts open.
--
-- 1. A post may be for "everyone" (lib/elite/tracker.ts AUDIENCES). It
--    reaches friends and clubs like "all", and also shows on the player's
--    profile to any player who opens it. Only a post sent as Everyone is
--    open: every post that exists today keeps the reach it was posted with.
-- 2. elite_profiles.private_account, default false. On: the player's
--    Everyone posts go to friends and clubs only. Posts are open only while
--    the account is findable (101 discoverable) AND not private.
--
-- Additive: the audience check is replaced by a wider one; no row changes.
-- Written only by our server (the service client); no policy is added.
-- UNTIL THIS IS APPLIED every account reads as private (fail closed,
-- lib/elite/discovery-read.ts), the switch is not shown, and a post sent
-- as Everyone is refused by the old check.

alter table public.elite_profiles
  add column if not exists private_account boolean not null default false;

alter table public.elite_training_logs
  drop constraint if exists elite_training_logs_audience_check;
alter table public.elite_training_logs
  add constraint elite_training_logs_audience_check check (audience in ('everyone', 'all', 'friends', 'clubs'));
