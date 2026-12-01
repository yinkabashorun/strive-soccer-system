-- =====================================================================
-- 099: THE AFFILIATE PROGRAM (Coach Yinka, Dec 1 2026: "store the
-- affiliate code on each account and lock it so codes can't stack").
-- =====================================================================
-- Coaches, creators and parents (18 and older) share a code. A player
-- whose account carries a code pays 10% less for Strive Pro every month
-- they stay; the affiliate earns a fixed $7.25 for every month that
-- player pays (25% of the full $29, his word). The rules are in
-- lib/elite/affiliate.ts; FirstPromoter pays affiliates once it is
-- switched on (lib/elite/firstpromoter.ts).
--
--   elite_affiliates          one row per code, made by a coach at
--                             /coach/affiliates (later mirrored from
--                             FirstPromoter: fp_ref_id)
--   elite_profiles            affiliate_code, when and how it was put on
--                             the account. SET ONCE, NEVER CHANGED: the
--                             trigger below refuses any change to a code
--                             that is already there, from any caller,
--                             the server included. That is the lock: an
--                             account can never carry a second code.
--   elite_affiliate_payments  one row per paid Strive Pro invoice of an
--                             account with a code (the Stripe webhook,
--                             invoice.paid), with the commission it earns:
--                             $7.25 on a month the player paid, $0 on a
--                             month that cost them nothing.
--
-- Additive: no row changes, nothing dropped. Every write is the server's
-- (service role); coaches read. Players have had no update policy on
-- elite_profiles since 008, so a browser cannot write the code either.
-- =====================================================================

create table if not exists public.elite_affiliates (
  code text primary key check (code ~ '^[A-Z0-9]{3,20}$'),
  name text not null check (char_length(name) between 2 and 60),
  kind text not null check (kind in ('coach', 'creator', 'parent')),
  email text,
  profile_id uuid references public.elite_profiles(id) on delete set null,
  fp_ref_id text,
  active boolean not null default true,
  created_by uuid references public.elite_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.elite_affiliates enable row level security;
create policy elite_affiliates_coach_read on public.elite_affiliates
  for select using (public.elite_is_coach());

alter table public.elite_profiles add column if not exists affiliate_code text;
alter table public.elite_profiles add column if not exists affiliate_at timestamptz;
alter table public.elite_profiles add column if not exists affiliate_via text;
alter table public.elite_profiles add constraint elite_profiles_affiliate_code_shape
  check (affiliate_code is null or affiliate_code ~ '^[A-Z0-9]{3,20}$');
alter table public.elite_profiles add constraint elite_profiles_affiliate_via_shape
  check (affiliate_via is null or affiliate_via in ('link', 'typed', 'coach'));
create index if not exists elite_profiles_affiliate_code_idx
  on public.elite_profiles (affiliate_code) where affiliate_code is not null;

-- THE LOCK. Once an account has a code, the code, when it was set and how
-- stay exactly as they are. No caller is exempt.
create or replace function public.elite_lock_affiliate_code()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if OLD.affiliate_code is not null and (
       NEW.affiliate_code is distinct from OLD.affiliate_code
    or NEW.affiliate_at is distinct from OLD.affiliate_at
    or NEW.affiliate_via is distinct from OLD.affiliate_via
  ) then
    raise exception 'affiliate code is locked';
  end if;
  return NEW;
end $$;
create trigger elite_lock_affiliate_code_trg
  before update on public.elite_profiles
  for each row execute function public.elite_lock_affiliate_code();

create table if not exists public.elite_affiliate_payments (
  invoice_id text primary key,
  profile_id uuid references public.elite_profiles(id) on delete set null,
  code text not null,
  amount_cents integer not null check (amount_cents >= 0),
  commission_cents integer not null check (commission_cents >= 0),
  paid_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists elite_affiliate_payments_code_idx on public.elite_affiliate_payments (code);
alter table public.elite_affiliate_payments enable row level security;
create policy elite_affiliate_payments_coach_read on public.elite_affiliate_payments
  for select using (public.elite_is_coach());
