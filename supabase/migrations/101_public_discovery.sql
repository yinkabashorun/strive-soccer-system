-- =====================================================================
-- 101: FIND ANYONE, AND THE PUBLIC BOARD (Dec 7 2026)
-- =====================================================================
-- Coach Yinka: "players should be able to look up friends names and add by
-- search, ... you can see anybody on the app and see how much they train and
-- be able to add them off of their profile. and add a public leaderboard
-- too".
--
-- One switch per account, "Show me in search and on the leaderboard"
-- (lib/elite/discovery.ts):
--   on   any player in the free app can find this player by name or
--        @username, open their public card (photo, short name, @username,
--        the star, level, Playing for, this week and all-time timed
--        training, clubs) and send a friend request, and the player is on
--        "Top players this week" when they timed training this week
--   off  none of that: the profile opens only for friends, clubmates and
--        coaches, the rule before Dec 7
-- Posts never change audience: friends and clubmates only.
--
-- ON BY DEFAULT for every account, existing ones included (his call; the
-- Privacy Policy says so and says how to turn it off). Only accounts with
-- role 'player' are ever findable; the code reads role as well.
--
-- Additive. Nothing is dropped, no policy is changed, no existing row
-- changes except gaining the column with its default. Safe to run twice.
-- The column is written only by our server (the service client), never by
-- a phone or a browser directly: no policy is added for it.
-- UNTIL THIS IS APPLIED nobody reads as findable (lib/elite/discovery-read.ts
-- fails closed): search finds friends only, the public board is not offered,
-- and the switch is not shown.
-- NOT APPLIED until Coach Yinka's word.
-- =====================================================================

alter table public.elite_profiles
  add column if not exists discoverable boolean not null default true;

comment on column public.elite_profiles.discoverable is
  'Show me in search and on the leaderboard (Dec 7 2026). True: any free-app player can find this player and see the public card; false: friends, clubmates and coaches only.';
