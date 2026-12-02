-- Referral v2: an affiliate-style LINK, and the person who shares it is the
-- one rewarded (owner, 2026-12-02, same day as v1).
--
-- A shares https://ad.therahomeai.com/moi/<code>. B taps it and installs the
-- app. Then:
--   * B makes a real account on a phone that has never had TheraHOME →
--     A gets a "join" voucher: 100 000đ off a combo/device, or 50 000đ off
--     a pillow/heat patch, whichever A buys.
--   * B buys → A CHOOSES: a voucher worth double (200 000đ / 100 000đ), or a
--     physical gift (heat patch + gel), which goes to CSKH as a 0đ order.
--     "Buys" means either an in-app order marked delivered, or B activating
--     a device bought anywhere else (Shopify, TikTok, phone), since
--     activation only happens with a purchase.
-- B gets nothing; v1's friend discount is set to 0 (config, not code).
--
-- How the app knows B came from A's link, best signal first:
--   1. Android: Google Play's install referrer, read by the app.
--   2. iPhone: the link page copies "TheraHOME <code>" to the clipboard when
--      B taps the App Store button; the app reads it once, on B's first
--      sign-in.
--   3. Otherwise: the same network. The link page logs a click with a hash
--      of the visitor's IP; a new account signing in from that IP within 48
--      hours is matched to the latest click. IPs are stored only as SHA-256
--      hashes and deleted after 7 days.
--   4. B can still type the code by hand under Profile → Mời bạn bè.
-- Anti-abuse: a brand-new account (under 30 days), not a customer yet, on a
-- device that has never been signed into TheraHOME before; at most 10 join
-- vouchers and 10 purchase rewards per sharer per calendar month.

update public.app_config set value_vi = '0' where key = 'referral_friend_discount_vnd';
insert into public.app_config (key, value_vi) values
  ('referral_join_device_vnd', '100000'),
  ('referral_join_accessory_vnd', '50000'),
  ('referral_order_device_vnd', '200000'),
  ('referral_order_accessory_vnd', '100000'),
  ('referral_gift_label', 'Miếng dán nóng + Gel')
on conflict (key) do nothing;

-- Vouchers now come in two kinds and two prices.
alter table public.referral_vouchers drop constraint if exists referral_vouchers_referral_id_key;
alter table public.referral_vouchers drop constraint if exists referral_vouchers_status_check;
alter table public.referral_vouchers
  add column if not exists kind text not null default 'order' check (kind in ('join', 'order')),
  add column if not exists amount_device numeric(12, 2),
  add column if not exists amount_accessory numeric(12, 2),
  add column if not exists gift_order_id uuid references public.app_orders(id) on delete set null;
update public.referral_vouchers set amount_device = coalesce(amount_device, amount), amount_accessory = coalesce(amount_accessory, amount);
alter table public.referral_vouchers
  add constraint referral_vouchers_status_check check (status in ('choice', 'pending', 'used', 'void', 'gift'));
create unique index if not exists referral_vouchers_referral_kind_key on public.referral_vouchers (referral_id, kind);

alter table public.referrals
  add column if not exists source text,
  add column if not exists device_id text;

create table if not exists public.referral_clicks (
  id bigint generated always as identity primary key,
  code text not null,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists referral_clicks_ip_idx on public.referral_clicks (ip_hash, created_at desc);
alter table public.referral_clicks enable row level security;
drop policy if exists "web staff read referral clicks" on public.referral_clicks;
create policy "web staff read referral clicks" on public.referral_clicks for select to authenticated
  using ('admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles()));

-- Which account a phone was FIRST signed into. A second account on the
-- same phone is how one person farms join vouchers, so it earns nothing.
create table if not exists public.user_devices (
  device_id text primary key,
  first_user_id uuid references auth.users(id) on delete set null,
  platform text,
  created_at timestamptz not null default now()
);
alter table public.user_devices enable row level security;
drop policy if exists "web staff read user devices" on public.user_devices;
create policy "web staff read user devices" on public.user_devices for select to authenticated
  using ('admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles()));

create or replace function public.referral_config_amount(p_key text)
returns numeric
language sql stable security definer set search_path = public
as $$
  select coalesce((select nullif(regexp_replace(value_vi, '\D', '', 'g'), '')::numeric from public.app_config where key = p_key), 0)
$$;
revoke all on function public.referral_config_amount(text) from public, anon, authenticated;

create or replace function public.vnd(p_amount numeric)
returns text
language sql immutable set search_path = public
as $$ select replace(to_char(p_amount, 'FM999,999,999'), ',', '.') || 'đ' $$;
revoke all on function public.vnd(numeric) from public, anon, authenticated;

-- The link page (anon) logs a tap. Unknown codes and floods are dropped.
create or replace function public.record_referral_click(p_code text, p_ip_hash text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if p_ip_hash is null or length(p_ip_hash) <> 64 then return; end if;
  if not exists (select 1 from public.referral_codes where code = v_code) then return; end if;
  if (select count(*) from public.referral_clicks where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 30 then return; end if;
  insert into public.referral_clicks (code, ip_hash) values (v_code, p_ip_hash);
  delete from public.referral_clicks where created_at < now() - interval '7 days';
end;
$$;
revoke all on function public.record_referral_click(text, text) from public;
grant execute on function public.record_referral_click(text, text) to anon, authenticated;

-- The caller's IP as PostgREST saw it, hashed the same way the link page
-- hashes it (sha256 hex of the first x-forwarded-for address).
create or replace function public.request_ip_hash()
returns text
language sql stable set search_path = public
as $$
  select case when ip = '' then null else encode(sha256(convert_to(ip, 'UTF8')), 'hex') end
  from (select trim(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)) as ip) h
$$;
revoke all on function public.request_ip_hash() from public, anon, authenticated;

-- Called by the app after every sign-in (one request). Records the phone,
-- and the first time a brand-new account shows up with a way to tell who
-- sent it, ties it to that sharer and pays the join voucher.
create or replace function public.referral_on_signin(p_device_id text, p_platform text default null, p_code text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_device text := nullif(trim(coalesce(p_device_id, '')), '');
  v_first uuid;
  v_code text := nullif(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), '');
  v_source text;
  v_referrer uuid;
  v_block text;
  v_referral uuid;
  v_month int;
  v_dev numeric := public.referral_config_amount('referral_join_device_vnd');
  v_acc numeric := public.referral_config_amount('referral_join_accessory_vnd');
  v_name text;
begin
  if v_user is null then raise exception 'not_signed_in'; end if;

  if v_device is not null then
    insert into public.user_devices (device_id, first_user_id, platform) values (v_device, v_user, p_platform)
    on conflict (device_id) do nothing;
    select first_user_id into v_first from public.user_devices where device_id = v_device;
  end if;

  v_block := public.referral_redeem_block(v_user);
  if v_block is not null then return jsonb_build_object('status', v_block); end if;

  if v_code is not null then
    v_source := case when p_code ~* 'therahome' then 'link' else 'code' end;
    -- "TheraHOME THAB12" (clipboard / install referrer) → "THAB12".
    v_code := regexp_replace(v_code, '^THERAHOME', '');
  else
    select c.code into v_code from public.referral_clicks c
     where c.ip_hash = public.request_ip_hash() and c.created_at > now() - interval '48 hours'
     order by c.created_at desc limit 1;
    v_source := 'network';
  end if;
  if v_code is null then return jsonb_build_object('status', 'none'); end if;

  select user_id into v_referrer from public.referral_codes where code = v_code;
  if v_referrer is null then return jsonb_build_object('status', 'invalid_code'); end if;
  if v_referrer = v_user then return jsonb_build_object('status', 'own_code'); end if;
  if exists (select 1 from public.referrals where referrer_id = v_user and referred_id = v_referrer) then
    return jsonb_build_object('status', 'mutual_referral');
  end if;
  -- A phone that was first used by another account (often the sharer's
  -- own) is not a new person.
  if v_first is not null and v_first <> v_user then
    return jsonb_build_object('status', 'device_used');
  end if;

  insert into public.referrals (referrer_id, referred_id, code, source, device_id)
  values (v_referrer, v_user, v_code, v_source, v_device)
  returning id into v_referral;

  select split_part(coalesce(nullif(trim(full_name), ''), 'Một người bạn'), ' ', -1) into v_name
    from public.profiles where id = v_user;

  select count(*) into v_month from public.referral_vouchers
   where user_id = v_referrer and kind = 'join' and created_at >= date_trunc('month', now());
  if v_month < 10 and v_dev > 0 then
    insert into public.referral_vouchers (user_id, referral_id, kind, amount, amount_device, amount_accessory, market, available_from, expires_at, status)
    values (v_referrer, v_referral, 'join', v_dev, v_dev, v_acc, 'VN', now(), now() + interval '180 days', 'pending');
    insert into public.notifications (user_id, type, title, body, destination, actor_is_official)
    values (v_referrer, 'ad',
      coalesce(v_name, 'Một người bạn') || ' vừa tải app từ link của bạn 🎉',
      'Bạn nhận voucher ' || public.vnd(v_dev) || ' cho combo/máy hoặc ' || public.vnd(v_acc) ||
        ' cho gối/miếng dán. Khi bạn ấy mua hàng, bạn được chọn thêm voucher gấp đôi hoặc quà miếng dán + gel.',
      'home', true);
  else
    insert into public.notifications (user_id, type, title, body, destination, actor_is_official)
    values (v_referrer, 'ad',
      coalesce(v_name, 'Một người bạn') || ' vừa tải app từ link của bạn 🎉',
      'Khi bạn ấy mua hàng, bạn được chọn voucher hoặc quà miếng dán + gel.',
      'home', true);
  end if;

  return jsonb_build_object('status', 'joined', 'source', v_source);
end;
$$;
revoke all on function public.referral_on_signin(text, text, text) from public, anon;
grant execute on function public.referral_on_signin(text, text, text) to authenticated;

-- v1's "enter a code" path is folded into referral_on_signin (it needs the
-- device check), so the old entry point goes.
drop function if exists public.redeem_referral_code(text);

-- The purchase reward: a choice for the sharer, decided in the app.
create or replace function public.grant_referral_purchase_reward(p_referral uuid, p_note text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r record;
  v_month int;
  v_dev numeric := public.referral_config_amount('referral_order_device_vnd');
  v_acc numeric := public.referral_config_amount('referral_order_accessory_vnd');
  v_gift text := coalesce((select value_vi from public.app_config where key = 'referral_gift_label'), 'Miếng dán nóng + Gel');
  v_name text;
begin
  select * into r from public.referrals where id = p_referral for update;
  if not found or r.status in ('delivered', 'void') then return; end if;

  select count(*) into v_month from public.referral_vouchers
   where user_id = r.referrer_id and kind = 'order' and created_at >= date_trunc('month', now());
  if v_month >= 10 then
    update public.referrals set status = 'void', note = 'monthly_cap', updated_at = now() where id = r.id;
    return;
  end if;

  update public.referrals set status = 'delivered', note = p_note, updated_at = now() where id = r.id;
  insert into public.referral_vouchers (user_id, referral_id, kind, amount, amount_device, amount_accessory, market, available_from, expires_at, status)
  values (r.referrer_id, r.id, 'order', v_dev, v_dev, v_acc, 'VN', now() + interval '14 days', now() + interval '180 days', 'choice')
  on conflict (referral_id, kind) do nothing;

  select split_part(coalesce(nullif(trim(full_name), ''), 'Một người bạn'), ' ', -1) into v_name
    from public.profiles where id = r.referred_id;
  insert into public.notifications (user_id, type, title, body, destination, actor_is_official)
  values (r.referrer_id, 'ad',
    coalesce(v_name, 'Bạn bè') || ' đã mua hàng — chọn quà của bạn 🎁',
    'Vào Hồ sơ → Mời bạn bè để chọn voucher ' || public.vnd(v_dev) || ' cho combo/máy (' || public.vnd(v_acc) ||
      ' cho gối/miếng dán) hoặc nhận quà ' || v_gift || '.',
    'home', true);
end;
$$;
revoke all on function public.grant_referral_purchase_reward(uuid, text) from public, anon, authenticated;

-- Order status → reward. Replaces v1's trigger function.
create or replace function public.referral_on_order_status()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  r record;
  v_referrer_phone text;
begin
  if new.status is not distinct from old.status then return new; end if;

  if new.status = 'cancelled' then
    if new.voucher_id is not null then
      update public.referral_vouchers set status = 'pending', used_order_id = null, used_at = null
       where id = new.voucher_id and status = 'used';
    end if;
    select * into r from public.referrals where order_id = new.id;
    if r.id is not null then
      if r.status = 'ordered' then
        update public.referrals set status = 'joined', order_id = null, friend_discount = 0, updated_at = now() where id = r.id;
      elsif r.status = 'delivered' then
        update public.referral_vouchers set status = 'void' where referral_id = r.id and kind = 'order' and status in ('choice', 'pending');
        update public.referrals set status = 'void', note = 'order_cancelled_after_delivery', updated_at = now() where id = r.id;
      end if;
    end if;
    return new;
  end if;

  if new.status = 'delivered' then
    select * into r from public.referrals where order_id = new.id and status = 'ordered';
    if r.id is null then return new; end if;
    select regexp_replace(coalesce(phone, ''), '\D', '', 'g') into v_referrer_phone from public.profiles where id = r.referrer_id;
    if (v_referrer_phone <> '' and right(v_referrer_phone, 9) = right(new.phone_digits, 9))
       or exists (select 1 from public.app_orders o where o.user_id = r.referrer_id and o.id <> new.id and right(o.phone_digits, 9) = right(new.phone_digits, 9)) then
      update public.referrals set status = 'void', note = 'same_phone_as_referrer', updated_at = now() where id = r.id;
      return new;
    end if;
    perform public.grant_referral_purchase_reward(r.id, 'in_app_order_delivered');
  end if;
  return new;
end;
$$;

-- A referred customer activating a device means they bought one, wherever
-- it was bought.
create or replace function public.referral_on_device_activated()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_referral uuid;
begin
  select id into v_referral from public.referrals
   where referred_id = new.user_id and status in ('joined', 'ordered');
  if v_referral is not null then
    perform public.grant_referral_purchase_reward(v_referral, 'device_activated');
  end if;
  return new;
end;
$$;
drop trigger if exists referral_on_device_activated on public.user_programs;
create trigger referral_on_device_activated
  after insert on public.user_programs
  for each row execute function public.referral_on_device_activated();

-- The sharer's choice for a purchase reward.
create or replace function public.choose_referral_reward(
  p_voucher uuid, p_choice text,
  p_name text default null, p_phone text default null, p_address text default null
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v record;
  v_order uuid;
  v_ref text;
  v_gift text := coalesce((select value_vi from public.app_config where key = 'referral_gift_label'), 'Miếng dán nóng + Gel');
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if v_user is null then raise exception 'not_signed_in'; end if;
  select * into v from public.referral_vouchers where id = p_voucher and user_id = v_user for update;
  if not found then raise exception 'voucher_not_found'; end if;
  if v.status <> 'choice' then raise exception 'already_chosen'; end if;

  if p_choice = 'voucher' then
    update public.referral_vouchers set status = 'pending' where id = v.id;
    return jsonb_build_object('ok', true, 'choice', 'voucher');
  end if;
  if p_choice <> 'gift' then raise exception 'invalid_choice'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 or length(v_digits) not between 7 and 15 or length(trim(coalesce(p_address, ''))) < 8 then
    raise exception 'invalid_address';
  end if;

  v_ref := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.app_orders (reference, user_id, product_name, market, quantity, list_price, unit_price, total_amount,
                                 customer_name, phone, phone_digits, address, note)
  values (v_ref, v_user, 'Quà giới thiệu · ' || v_gift, v.market, 1, 0, 0, 0,
          trim(p_name), trim(p_phone), v_digits, trim(p_address), 'Quà cảm ơn vì đã giới thiệu bạn bè (miễn phí)')
  returning id into v_order;
  update public.referral_vouchers set status = 'gift', gift_order_id = v_order where id = v.id;
  perform public.raise_staff_alert('chat', 'gift:' || v_order::text, v_user,
    'Quà giới thiệu cần gửi · ' || v_gift,
    '#' || v_ref || ' · ' || trim(p_name) || ' · ' || trim(p_phone) || ' · ' || trim(p_address));
  return jsonb_build_object('ok', true, 'choice', 'gift', 'reference', v_ref);
end;
$$;
revoke all on function public.choose_referral_reward(uuid, text, text, text, text) from public, anon;
grant execute on function public.choose_referral_reward(uuid, text, text, text, text) to authenticated;

create or replace function public.apply_referral_to_order(p_order uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  o record;
  r record;
  v record;
  v_device boolean;
  v_amount numeric;
  v_discount numeric := 0;
  v_total numeric;
begin
  select * into o from public.app_orders where id = p_order for update;
  if not found then
    return jsonb_build_object('referral_discount', 0, 'voucher_discount', 0, 'total', 0);
  end if;
  if o.referral_id is not null or o.voucher_id is not null then
    return jsonb_build_object('referral_discount', o.referral_discount, 'voucher_discount', o.voucher_discount, 'total', o.total_amount);
  end if;
  v_total := o.total_amount;

  -- A referred customer's first in-app order is tied to the referral (that
  -- is how the sharer's purchase reward is found later). The friend
  -- discount is config, currently 0.
  select * into r from public.referrals
   where referred_id = o.user_id and status = 'joined' and order_id is null for update;
  if r.id is not null then
    v_discount := least(public.referral_amount('referral_friend_discount_vnd', o.market), v_total);
    update public.referrals set status = 'ordered', order_id = o.id, friend_discount = v_discount, updated_at = now() where id = r.id;
    update public.app_orders set referral_id = r.id, referral_discount = v_discount, total_amount = v_total - v_discount where id = o.id;
    v_total := v_total - v_discount;
    if v_discount > 0 then
      return jsonb_build_object('referral_discount', v_discount, 'voucher_discount', 0, 'total', v_total);
    end if;
  end if;

  -- Voucher value depends on what is bought: the main category (devices,
  -- combos) or anything else (pillow, heat patch). One voucher per order.
  select coalesce(sc.is_primary, false) into v_device
    from public.store_items si left join public.store_categories sc on sc.id = si.category_id
   where si.id = o.store_item_id;
  v_device := coalesce(v_device, false);

  select * into v from public.referral_vouchers
   where user_id = o.user_id and status = 'pending' and market = o.market
     and available_from <= now() and expires_at > now()
   order by case when v_device then amount_device else amount_accessory end desc, expires_at
   limit 1
   for update skip locked;
  if v.id is not null then
    v_amount := case when v_device then coalesce(v.amount_device, v.amount) else coalesce(v.amount_accessory, v.amount) end;
    v_discount := least(v_amount, v_total);
    update public.referral_vouchers set status = 'used', used_order_id = o.id, used_at = now() where id = v.id;
    update public.app_orders set voucher_id = v.id, voucher_discount = v_discount, total_amount = v_total - v_discount where id = o.id;
    return jsonb_build_object('referral_discount', 0, 'voucher_discount', v_discount, 'total', v_total - v_discount);
  end if;

  return jsonb_build_object('referral_discount', 0, 'voucher_discount', 0, 'total', v_total);
end;
$$;
revoke all on function public.apply_referral_to_order(uuid) from public, anon, authenticated;

create or replace function public.my_referral()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_code text;
  v_mine record;
  v_block text;
begin
  if v_user is null then raise exception 'not_signed_in'; end if;
  v_code := public.ensure_referral_code(v_user);
  select r.code into v_mine from public.referrals r where r.referred_id = v_user;
  v_block := public.referral_redeem_block(v_user);
  return jsonb_build_object(
    'code', v_code,
    'link', 'https://ad.therahomeai.com/moi/' || v_code,
    'join_device', public.referral_config_amount('referral_join_device_vnd'),
    'join_accessory', public.referral_config_amount('referral_join_accessory_vnd'),
    'order_device', public.referral_config_amount('referral_order_device_vnd'),
    'order_accessory', public.referral_config_amount('referral_order_accessory_vnd'),
    'gift_label', coalesce((select value_vi from public.app_config where key = 'referral_gift_label'), 'Miếng dán nóng + Gel'),
    'invited', (select count(*) from public.referrals where referrer_id = v_user),
    'purchased', (select count(*) from public.referrals where referrer_id = v_user and status = 'delivered'),
    'vouchers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id,
        'kind', v.kind,
        'amount_device', coalesce(v.amount_device, v.amount),
        'amount_accessory', coalesce(v.amount_accessory, v.amount),
        'available_from', v.available_from,
        'expires_at', v.expires_at,
        'state', case
          when v.status in ('choice', 'used', 'void', 'gift') then v.status
          when v.expires_at <= now() then 'expired'
          when v.available_from > now() then 'waiting'
          else 'available' end
      ) order by (v.status = 'choice') desc, v.created_at desc)
      from public.referral_vouchers v where v.user_id = v_user
    ), '[]'::jsonb),
    'used_code', v_mine.code,
    'can_redeem', v_block is null,
    'redeem_block', v_block
  );
end;
$$;
revoke all on function public.my_referral() from public, anon;
grant execute on function public.my_referral() to authenticated;
