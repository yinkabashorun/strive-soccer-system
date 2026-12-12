-- =====================================================================
-- 104: OPEN POSTS AND THE PRIVATE ACCOUNT (Dec 10 2026)
-- =====================================================================
-- Coach Yinka: "you should be able to see profiles before even adding them
-- ... feel more like Instagram and open"; "It should be open mainly. They
-- should be default open".
--
-- elite_profiles.private_account, default false. A post for Everyone (the
-- stored audience 'all', every post's default) shows on the player's profile
-- to any player while the account is findable (101) and not private. On: the
-- player's posts go to friends and clubs only. Friends only and Clubs only
-- posts never open.
--
-- Additive: one column with its default; no row changes, no policy added
-- (written only by our server). UNTIL THIS IS APPLIED every account reads
-- as private and nothing opens (lib/elite/discovery-read.ts fails closed).

alter table public.elite_profiles
  add column if not exists private_account boolean not null default false;
