-- 110: REPLAYS THE COACH PUBLISHES OR DELETES (Coach Yinka, Dec 24 2026: "make
-- it so i can delete or publish"). A Sunday Live recording from Mux arrives as
-- a DRAFT: members never see it until a coach taps Publish on /coach/calls.
-- Delete removes the recording from Mux (by its asset id) and from the row.
--
--   elite_live_calls  + replay_asset_id      the Mux asset behind the
--                                            recording, written by the webhook
--                                            (video.asset.ready, data.id)
--                     + replay_published_at  when a coach published it; null
--                                            is a draft
--
-- Additive only: two columns, nothing dropped, no existing row touched. A
-- recording already on a row from 109 stays a DRAFT until a coach publishes
-- it. UNTIL THIS IS APPLIED the server reads every Mux recording as a draft
-- (fails closed) and a replay link the coach typed shows as before.

alter table public.elite_live_calls
  add column if not exists replay_asset_id text
    check (replay_asset_id is null or replay_asset_id ~ '^[A-Za-z0-9]{1,100}$'),
  add column if not exists replay_published_at timestamptz;
