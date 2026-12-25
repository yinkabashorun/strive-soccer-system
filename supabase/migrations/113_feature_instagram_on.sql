-- 113: "Feature me on Strive's Instagram" starts ON (Dec 25 2026).
-- Coach Yinka: "this shit needs to be auto turned on", then, asked how, "On
-- for everyone": on for every new account and turned on for every existing
-- account, any age. Anyone can still turn it off in Settings, and Strive
-- posts only players who make the weekly top 5 (lib/elite/leaderboard-post.ts).
-- Supersedes 106's "off for everyone until the player turns it on".
alter table public.elite_profiles
  alter column feature_instagram set default true;

update public.elite_profiles set feature_instagram = true where feature_instagram = false;
