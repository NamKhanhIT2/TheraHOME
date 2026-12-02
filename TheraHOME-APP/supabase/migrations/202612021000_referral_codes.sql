-- Referral codes: "Mời bạn bè" (owner, 2026-12-02).
--
-- Each account has its own code. A friend who is NEW to TheraHOME enters it
-- once and gets money off their first in-app order. When that order is
-- delivered, the person who invited them earns a voucher, usable on their own
-- next in-app order once the 14-day return window has passed.
--
-- Rules (the same text is shown to customers in app/profile/referral.tsx):
--   1. One code per account, generated on first use: TH + 4 characters,
--      without 0/O/1/I so it can be read out over the phone.
--   2. A code is entered once per account, never your own, and never back
--      by somebody you referred.
--   3. Only a NEW customer can enter a code: account younger than 30 days,
--      no activated device, no live in-app order. App Review accounts skip
--      this so the feature can be reviewed (memory: review account is
--      unrestricted).
--   4. Friend: `referral_friend_discount_vnd` (50 000đ) off their FIRST
--      in-app order.
--   5. Referrer: `referral_reward_vnd` (50 000đ) voucher once that order is
--      'delivered'. Usable from delivery + 14 days, expires after 180 days,
--      one voucher per order, applied automatically.
--   6. No reward if the friend's order uses the referrer's own phone number,
--      or past 10 rewards in a calendar month. Cancelling the order gives
--      the friend's discount back and voids the referrer's voucher.
--   7. Money amounts apply to the VN market only for now. Other markets are
--      tracked but get no discount until their amounts are configured.
--
-- All writes go through SECURITY DEFINER functions. The tables have no
-- client policies except staff read.

insert into public.app_config (key, value_vi) values
  ('referral_friend_discount_vnd', '50000'),
  ('referral_reward_vnd', '50000')
on conflict (key) do nothing;

create table if not exists public.referral_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^TH[A-HJ-NP-Z2-9]{4}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users(id) on delete cascade,
  referred_id uuid not null unique references auth.users(id) on delete cascade,
  code text not null,
  status text not null default 'joined' check (status in ('joined', 'ordered', 'delivered', 'void')),
  order_id uuid references public.app_orders(id) on delete set null,
  friend_discount numeric(12, 2) not null default 0,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (referrer_id <> referred_id)
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id);
create index if not exists referrals_order_idx on public.referrals (order_id);

create table if not exists public.referral_vouchers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  referral_id uuid not null unique references public.referrals(id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  market text not null,
  available_from timestamptz not null,
  expires_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'used', 'void')),
  used_order_id uuid references public.app_orders(id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists referral_vouchers_user_idx on public.referral_vouchers (user_id, status);

alter table public.app_orders
  add column if not exists referral_id uuid references public.referrals(id) on delete set null,
  add column if not exists referral_discount numeric(12, 2) not null default 0,
  add column if not exists voucher_id uuid references public.referral_vouchers(id) on delete set null,
  add column if not exists voucher_discount numeric(12, 2) not null default 0;

alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;
alter table public.referral_vouchers enable row level security;

drop policy if exists "web staff read referral codes" on public.referral_codes;
create policy "web staff read referral codes" on public.referral_codes for select to authenticated
  using ('admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles()));
drop policy if exists "web staff read referrals" on public.referrals;
create policy "web staff read referrals" on public.referrals for select to authenticated
  using ('admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles()));
drop policy if exists "web staff read referral vouchers" on public.referral_vouchers;
create policy "web staff read referral vouchers" on public.referral_vouchers for select to authenticated
  using ('admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles()));

-- Amount for a market, from app_config. 0 = no money for that market.
create or replace function public.referral_amount(p_key text, p_market text)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select case when p_market = 'VN'
    then coalesce((select nullif(regexp_replace(value_vi, '\D', '', 'g'), '')::numeric from public.app_config where key = p_key), 0)
    else 0 end
$$;
revoke all on function public.referral_amount(text, text) from public, anon, authenticated;

-- The caller's code, created on first ask.
create or replace function public.ensure_referral_code(p_user uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_try int := 0;
begin
  select code into v_code from public.referral_codes where user_id = p_user;
  if v_code is not null then return v_code; end if;
  loop
    v_try := v_try + 1;
    v_code := 'TH' || (
      select string_agg(substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1), '')
      from generate_series(1, 4)
    );
    begin
      insert into public.referral_codes (user_id, code) values (p_user, v_code);
      return v_code;
    exception when unique_violation then
      -- Another request created this user's code at the same moment.
      select code into v_code from public.referral_codes where user_id = p_user;
      if v_code is not null then return v_code; end if;
      if v_try > 20 then raise exception 'referral_code_unavailable'; end if;
    end;
  end loop;
end;
$$;
revoke all on function public.ensure_referral_code(uuid) from public, anon, authenticated;

-- Whether this account may still enter somebody's code, and why not.
create or replace function public.referral_redeem_block(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (select 1 from public.referrals where referred_id = p_user) then 'already_redeemed'
    when (select account_type from public.profiles where id = p_user) = 'review' then null
    when (select created_at from public.profiles where id = p_user) < now() - interval '30 days' then 'not_new_account'
    when exists (select 1 from public.user_programs where user_id = p_user) then 'already_customer'
    when exists (select 1 from public.app_orders where user_id = p_user and status <> 'cancelled') then 'already_customer'
    else null
  end
$$;
revoke all on function public.referral_redeem_block(uuid) from public, anon, authenticated;

-- Everything the "Mời bạn bè" screen and the order form need, in one call.
create or replace function public.my_referral()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_market text;
  v_code text;
  v_mine record;
  v_block text;
begin
  if v_user is null then raise exception 'not_signed_in'; end if;
  select coalesce(country, 'VN') into v_market from public.profiles where id = v_user;
  v_market := coalesce(v_market, 'VN');
  v_code := public.ensure_referral_code(v_user);
  select r.code, r.status, r.order_id into v_mine from public.referrals r where r.referred_id = v_user;
  v_block := public.referral_redeem_block(v_user);

  return jsonb_build_object(
    'code', v_code,
    'market', v_market,
    'friend_discount', public.referral_amount('referral_friend_discount_vnd', v_market),
    'reward', public.referral_amount('referral_reward_vnd', v_market),
    'invited', (select count(*) from public.referrals where referrer_id = v_user),
    'ordered', (select count(*) from public.referrals where referrer_id = v_user and status in ('ordered', 'delivered')),
    'delivered', (select count(*) from public.referrals where referrer_id = v_user and status = 'delivered'),
    'vouchers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id,
        'amount', v.amount,
        'available_from', v.available_from,
        'expires_at', v.expires_at,
        'state', case
          when v.status = 'used' then 'used'
          when v.status = 'void' then 'void'
          when v.expires_at <= now() then 'expired'
          when v.available_from > now() then 'waiting'
          else 'available' end
      ) order by v.created_at desc)
      from public.referral_vouchers v where v.user_id = v_user
    ), '[]'::jsonb),
    'used_code', v_mine.code,
    -- The friend discount still waiting for this account's first order.
    'pending_friend_discount', case
      when v_mine.status = 'joined' and v_mine.order_id is null
        then public.referral_amount('referral_friend_discount_vnd', v_market)
      else 0 end,
    'can_redeem', v_block is null,
    'redeem_block', v_block
  );
end;
$$;
revoke all on function public.my_referral() from public, anon;
grant execute on function public.my_referral() to authenticated;

create or replace function public.redeem_referral_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_referrer uuid;
  v_block text;
  v_name text;
  v_market text;
  v_reward numeric;
begin
  if v_user is null then raise exception 'not_signed_in'; end if;
  select user_id into v_referrer from public.referral_codes where code = v_code;
  if v_referrer is null then raise exception 'invalid_code'; end if;
  if v_referrer = v_user then raise exception 'own_code'; end if;
  if exists (select 1 from public.referrals where referrer_id = v_user and referred_id = v_referrer) then
    raise exception 'mutual_referral';
  end if;
  v_block := public.referral_redeem_block(v_user);
  if v_block is not null then raise exception '%', v_block; end if;

  insert into public.referrals (referrer_id, referred_id, code) values (v_referrer, v_user, v_code);

  -- Tell the referrer, in their own inbox. Only a first name: the friend's
  -- full name and contact details are not the referrer's to see.
  select split_part(coalesce(nullif(trim(full_name), ''), 'Một người bạn'), ' ', -1)
    into v_name from public.profiles where id = v_user;
  select coalesce(country, 'VN') into v_market from public.profiles where id = v_referrer;
  v_reward := public.referral_amount('referral_reward_vnd', coalesce(v_market, 'VN'));
  insert into public.notifications (user_id, type, title, body, destination, actor_is_official)
  values (
    v_referrer, 'ad',
    'Bạn bè vừa dùng mã của bạn',
    coalesce(v_name, 'Một người bạn') || ' đã nhập mã ' || v_code ||
      case when v_reward > 0
        then '. Khi đơn đầu tiên của bạn ấy giao thành công, bạn sẽ có ưu đãi ' || replace(to_char(v_reward, 'FM999,999,999'), ',', '.') || 'đ.'
        else '.' end,
    'home', true
  );

  return jsonb_build_object('ok', true, 'friend_discount',
    public.referral_amount('referral_friend_discount_vnd', coalesce((select country from public.profiles where id = v_user), 'VN')));
end;
$$;
revoke all on function public.redeem_referral_code(text) from public, anon;
grant execute on function public.redeem_referral_code(text) to authenticated;

-- Called by place-app-order (service role) right after it inserts an
-- order. Applies at most ONE discount: the friend discount on a first
-- order, otherwise the oldest usable voucher. Returns what was applied.
create or replace function public.apply_referral_to_order(p_order uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o record;
  r record;
  v record;
  v_amount numeric;
  v_discount numeric := 0;
begin
  select * into o from public.app_orders where id = p_order for update;
  if not found then
    return jsonb_build_object('referral_discount', 0, 'voucher_discount', 0, 'total', 0);
  end if;
  if o.referral_id is not null or o.voucher_id is not null then
    return jsonb_build_object('referral_discount', o.referral_discount, 'voucher_discount', o.voucher_discount, 'total', o.total_amount);
  end if;

  select * into r from public.referrals
   where referred_id = o.user_id and status = 'joined' and order_id is null
   for update;
  if r.id is not null then
    v_amount := public.referral_amount('referral_friend_discount_vnd', o.market);
    v_discount := least(v_amount, o.total_amount);
    update public.referrals
       set status = 'ordered', order_id = o.id, friend_discount = v_discount, updated_at = now()
     where id = r.id;
    update public.app_orders
       set referral_id = r.id, referral_discount = v_discount, total_amount = o.total_amount - v_discount
     where id = o.id;
    return jsonb_build_object('referral_discount', v_discount, 'voucher_discount', 0, 'total', o.total_amount - v_discount);
  end if;

  select * into v from public.referral_vouchers
   where user_id = o.user_id and status = 'pending' and market = o.market
     and available_from <= now() and expires_at > now()
   order by expires_at
   limit 1
   for update skip locked;
  if v.id is not null then
    v_discount := least(v.amount, o.total_amount);
    update public.referral_vouchers set status = 'used', used_order_id = o.id, used_at = now() where id = v.id;
    update public.app_orders
       set voucher_id = v.id, voucher_discount = v_discount, total_amount = o.total_amount - v_discount
     where id = o.id;
    return jsonb_build_object('referral_discount', 0, 'voucher_discount', v_discount, 'total', o.total_amount - v_discount);
  end if;

  return jsonb_build_object('referral_discount', 0, 'voucher_discount', 0, 'total', o.total_amount);
end;
$$;
revoke all on function public.apply_referral_to_order(uuid) from public, anon, authenticated;

-- Order status → referral outcome. Runs on CSKH's status changes in the
-- WEB orders queue.
create or replace function public.referral_on_order_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_amount numeric;
  v_referrer_phone text;
  v_month_count int;
begin
  if new.status is not distinct from old.status then return new; end if;

  if new.status = 'cancelled' then
    -- A voucher spent on a cancelled order goes back to its owner.
    if new.voucher_id is not null then
      update public.referral_vouchers set status = 'pending', used_order_id = null, used_at = null
       where id = new.voucher_id and status = 'used';
    end if;
    select * into r from public.referrals where order_id = new.id;
    if r.id is not null then
      if r.status = 'ordered' then
        -- The friend keeps their discount for a later order.
        update public.referrals set status = 'joined', order_id = null, friend_discount = 0, updated_at = now() where id = r.id;
      elsif r.status = 'delivered' then
        update public.referral_vouchers set status = 'void' where referral_id = r.id and status = 'pending';
        update public.referrals set status = 'void', note = 'order_cancelled_after_delivery', updated_at = now() where id = r.id;
      end if;
    end if;
    return new;
  end if;

  if new.status = 'delivered' then
    select * into r from public.referrals where order_id = new.id and status = 'ordered';
    if r.id is null then return new; end if;

    -- The same person on both sides: the order's phone is the referrer's own.
    select regexp_replace(coalesce(phone, ''), '\D', '', 'g') into v_referrer_phone from public.profiles where id = r.referrer_id;
    if (v_referrer_phone <> '' and right(v_referrer_phone, 9) = right(new.phone_digits, 9))
       or exists (select 1 from public.app_orders o where o.user_id = r.referrer_id and right(o.phone_digits, 9) = right(new.phone_digits, 9)) then
      update public.referrals set status = 'void', note = 'same_phone_as_referrer', updated_at = now() where id = r.id;
      return new;
    end if;

    select count(*) into v_month_count from public.referral_vouchers
     where user_id = r.referrer_id and created_at >= date_trunc('month', now());
    if v_month_count >= 10 then
      update public.referrals set status = 'void', note = 'monthly_cap', updated_at = now() where id = r.id;
      return new;
    end if;

    update public.referrals set status = 'delivered', updated_at = now() where id = r.id;
    v_amount := public.referral_amount('referral_reward_vnd', new.market);
    if v_amount > 0 then
      insert into public.referral_vouchers (user_id, referral_id, amount, market, available_from, expires_at)
      values (r.referrer_id, r.id, v_amount, new.market, now() + interval '14 days', now() + interval '180 days')
      on conflict (referral_id) do nothing;
      insert into public.notifications (user_id, type, title, body, destination, actor_is_official)
      values (
        r.referrer_id, 'ad',
        'Bạn nhận được ưu đãi giới thiệu',
        'Đơn của bạn bè bạn mời đã giao thành công. Ưu đãi ' || replace(to_char(v_amount, 'FM999,999,999'), ',', '.') ||
          'đ dùng được từ ' || to_char((now() + interval '14 days') at time zone 'Asia/Ho_Chi_Minh', 'DD/MM') ||
          ' và tự trừ vào đơn đặt tiếp theo trong app.',
        'home', true
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists referral_on_order_status on public.app_orders;
create trigger referral_on_order_status
  after update of status on public.app_orders
  for each row execute function public.referral_on_order_status();
