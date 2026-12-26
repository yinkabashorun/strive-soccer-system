-- THE SMALL PHOTO'S CORNER (Coach Yinka, Dec 26 2026: "you should be also
-- able to control where the small photo is ... everything must also look the
-- same / intergrate to the actual feed"). A clock post keeps the corner its
-- small photo was put in on the training card and which photo was the big
-- one, so the feed shows it the same way (lib/elite/photo-corner.ts).
-- Additive: every post that exists reads top right with the finish photo big.
alter table public.elite_training_logs
  add column if not exists inset_corner text not null default 'tr',
  add column if not exists lead text not null default 'finish';

do $$ begin
  alter table public.elite_training_logs
    add constraint elite_training_logs_inset_corner_check check (inset_corner in ('tl', 'tr', 'bl', 'br'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.elite_training_logs
    add constraint elite_training_logs_lead_check check (lead in ('finish', 'start'));
exception when duplicate_object then null; end $$;
