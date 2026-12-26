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

-- THE QUOTE ON THE POST (Dec 26 2026: "make sure now all the posts on the
-- feed are the same cards as the ones that will be saved to your phone"):
-- the quote picked for the training card (an id from lib/elite/quotes.ts)
-- and where it sat, how big, its font and colour, so the feed draws the same
-- card (lib/elite/session-card.ts cleanQuoteLook). Empty: no quote.
alter table public.elite_training_logs
  add column if not exists quote_id text,
  add column if not exists quote_style jsonb;

do $$ begin
  alter table public.elite_training_logs
    add constraint elite_training_logs_quote_id_check check (quote_id is null or char_length(quote_id) between 3 and 60);
exception when duplicate_object then null; end $$;
