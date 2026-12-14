-- 106: "Feature me on Strive's Instagram" (Coach Yinka, Dec 14 2026).
-- A player's own yes to being on the weekly top-5 post on Strive's
-- Instagram (profile photo, name, @username, training time). Off for
-- everyone: nobody is posted until they turn it on in Settings. Read and
-- written by our server only (lib/elite/discovery-read.ts), for the
-- signed-in player's own row.
alter table public.elite_profiles
  add column if not exists feature_instagram boolean not null default false;
