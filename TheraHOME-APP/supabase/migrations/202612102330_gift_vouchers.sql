-- Gift vouchers (owner, 2026-12-10): the console's "Voucher" tab gives a
-- chosen group of customers a voucher — a code, worth an amount or a
-- percentage off — announced by a notification and a push. The customer
-- types the code (or taps it) in the order form; it comes off the order.
--
--   * voucher_campaigns — one round: code, market, discount, validity,
--     audience, the notification's copy, and when to send it.
--   * voucher_grants    — who received it; one row per customer, spent at
--     most once (status 'used', with the order it went on).
--   * app_orders.gift_voucher_* — what an order spent.
--
-- Audiences: everyone, not activated (no user_programs row), activated (any
-- device, or one roadmap product), never ordered in the app, or a pasted
-- list of phone numbers/emails. "Customers" means account_type 'normal' in
-- the voucher's market (a profile with no country counts as VN), except for
-- the pasted list, which matches any account it names — staff can then test
-- on their own phone number.
--
-- A code works only for the customers it was given to, on any product
-- including Quà Tết, one voucher per order. App Review accounts may use any
-- live code, granted at the moment they use it: they must get through every
-- gate in the app.
--
-- Sending: the console sets send_at and status 'scheduled'; the existing
-- dispatch-upsell-campaigns cron (every 5 minutes) calls
-- grant_voucher_campaign(), which writes the grants and the inbox rows in
-- one transaction and returns who to push. A second run grants nobody twice.
--
-- Money is decided here, in apply_gift_voucher_to_order(), called by
-- place-app-order with the service role, under a row lock — a voucher can
-- never be spent twice. The app's figure is display only.

create table if not exists public.voucher_campaigns (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{4,20}$'),
  name text not null check (length(btrim(name)) between 1 and 80),
  market text not null default 'VN' check (market in ('VN', 'US', 'MALAY')),
  discount_type text not null check (discount_type in ('amount', 'percent')),
  discount_value numeric(12, 2) not null check (discount_value > 0),
  max_discount numeric(12, 2) check (max_discount is null or max_discount > 0),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  audience text not null check (audience in ('all', 'unactivated', 'activated', 'never_ordered', 'contacts')),
  audience_product_id text,
  audience_contacts text[] not null default '{}',
  title text not null check (length(btrim(title)) between 1 and 120),
  body text not null check (length(btrim(body)) between 1 and 500),
  title_en text,
  body_en text,
  title_ms text,
  body_ms text,
  destination text not null default 'store' check (destination in ('store', 'home', 'roadmap', 'community')),
  send_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'processing', 'sent')),
  processing_started_at timestamptz,
  sent_at timestamptz,
  recipient_count integer,
  enabled boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  check (discount_type <> 'percent' or discount_value <= 100),
  check (expires_at > starts_at)
);

create table if not exists public.voucher_grants (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.voucher_campaigns(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'available' check (status in ('available', 'used')),
  used_order_id uuid references public.app_orders(id) on delete set null,
  used_at timestamptz,
  discount_amount numeric(12, 2),
  created_at timestamptz not null default now(),
  unique (campaign_id, user_id)
);
create index if not exists voucher_grants_user_idx on public.voucher_grants (user_id, status);

alter table public.app_orders
  add column if not exists gift_voucher_id uuid references public.voucher_grants(id) on delete set null,
  add column if not exists gift_voucher_code text,
  add column if not exists gift_voucher_discount numeric(12, 2) not null default 0;

alter table public.voucher_campaigns enable row level security;
alter table public.voucher_grants enable row level security;

-- Admin reads both tables directly (the console's lists); every write goes
-- through the functions below. Customers read neither — my_vouchers() and
-- check_voucher_code() hand them only their own, and only what they need.
drop policy if exists "web admin read voucher campaigns" on public.voucher_campaigns;
create policy "web admin read voucher campaigns" on public.voucher_campaigns for select to authenticated
  using ('admin' = any (public.current_web_roles()));
drop policy if exists "web admin read voucher grants" on public.voucher_grants;
create policy "web admin read voucher grants" on public.voucher_grants for select to authenticated
  using ('admin' = any (public.current_web_roles()));

create or replace function public.voucher_admin_guard()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not ('admin' = any (public.current_web_roles())) then
    raise exception 'voucher_admin_only' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.voucher_admin_guard() from public, anon;
grant execute on function public.voucher_admin_guard() to authenticated;

-- A phone number's comparable form: its last nine digits, so 0395…, +84395…
-- and 84395… are one number. Emails compare lower-cased.
create or replace function public.voucher_contact_key(p_contact text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_contact is null or btrim(p_contact) = '' then null
    when position('@' in p_contact) > 0 then lower(btrim(p_contact))
    when length(regexp_replace(p_contact, '\D', '', 'g')) >= 9 then right(regexp_replace(p_contact, '\D', '', 'g'), 9)
    else null
  end;
$$;

-- Who an audience is, right now.
create or replace function public.voucher_audience(p_market text, p_audience text, p_product text, p_contacts text[])
returns table (user_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  with keys as (
    select distinct public.voucher_contact_key(c) as k
      from unnest(coalesce(p_contacts, '{}'::text[])) as c
  ),
  candidates as (
    select p.id, p.account_type, p.email, p.phone
      from public.profiles p
     where p.deleted_at is null
       and coalesce(p.country, 'VN') = p_market
  )
  select c.id
    from candidates c
   where case p_audience
     when 'all' then c.account_type = 'normal'
     when 'unactivated' then c.account_type = 'normal'
       and not exists (select 1 from public.user_programs up where up.user_id = c.id)
     when 'activated' then c.account_type = 'normal'
       and exists (select 1 from public.user_programs up
                    where up.user_id = c.id and (p_product is null or up.product_id = p_product))
     when 'never_ordered' then c.account_type = 'normal'
       and not exists (select 1 from public.app_orders o where o.user_id = c.id)
     when 'contacts' then exists (
       select 1 from keys
        where keys.k is not null
          and (
            keys.k = public.voucher_contact_key(c.email)
            or keys.k = public.voucher_contact_key(c.phone)
            or keys.k in (select public.voucher_contact_key(au.email) from auth.users au where au.id = c.id)
            or keys.k in (select public.voucher_contact_key(uac.normalized_value) from public.user_access_contacts uac where uac.user_id = c.id)
            or keys.k in (select public.voucher_contact_key(o.phone_digits) from public.app_orders o where o.user_id = c.id)
          )
     )
     else false
   end;
$$;
revoke all on function public.voucher_audience(text, text, text, text[]) from public, anon, authenticated;

-- What one voucher takes off a subtotal: an amount, or a percentage capped
-- at max_discount; never more than the subtotal. Whole đồng in VN, cents
-- elsewhere. src/lib/vouchers.ts repeats this for display.
create or replace function public.voucher_discount(
  p_type text, p_value numeric, p_max numeric, p_subtotal numeric, p_market text
)
returns numeric
language sql
immutable
set search_path = public
as $$
  select round(
    greatest(0, least(
      p_subtotal,
      case when p_type = 'percent'
        then least(coalesce(p_max, p_subtotal), p_subtotal * p_value / 100)
        else p_value
      end
    )),
    case when p_market = 'VN' then 0 else 2 end
  );
$$;

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------

create or replace function public.staff_voucher_campaigns()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.voucher_admin_guard();
  return coalesce((
    select jsonb_agg(to_jsonb(c) || jsonb_build_object(
      'granted', (select count(*) from public.voucher_grants g where g.campaign_id = c.id),
      'used', (select count(*) from public.voucher_grants g where g.campaign_id = c.id and g.status = 'used'),
      'discount_total', (select coalesce(sum(g.discount_amount), 0) from public.voucher_grants g where g.campaign_id = c.id and g.status = 'used'),
      'order_total', (select coalesce(sum(o.total_amount), 0) from public.app_orders o
                       join public.voucher_grants g on g.id = o.gift_voucher_id
                      where g.campaign_id = c.id and o.status <> 'cancelled')
    ) order by c.created_at desc)
    from public.voucher_campaigns c
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.staff_voucher_campaigns() from public, anon;
grant execute on function public.staff_voucher_campaigns() to authenticated;

-- How many customers an audience reaches now — the console shows it before
-- anything is sent.
create or replace function public.staff_preview_voucher_audience(p jsonb)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_contacts text[];
begin
  perform public.voucher_admin_guard();
  select coalesce(array_agg(value), '{}') into v_contacts
    from jsonb_array_elements_text(coalesce(p -> 'audience_contacts', '[]'::jsonb));
  return (
    select count(*)::int from public.voucher_audience(
      coalesce(p ->> 'market', 'VN'),
      p ->> 'audience',
      nullif(btrim(coalesce(p ->> 'audience_product_id', '')), ''),
      v_contacts
    )
  );
end;
$$;
revoke all on function public.staff_preview_voucher_audience(jsonb) from public, anon;
grant execute on function public.staff_preview_voucher_audience(jsonb) to authenticated;

-- Create or edit a round. Only before it is sent: afterwards customers hold
-- the voucher as it was announced, so only the on/off switch changes it.
create or replace function public.staff_save_voucher_campaign(p jsonb)
returns public.voucher_campaigns
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_code text := upper(btrim(coalesce(p ->> 'code', '')));
  v_type text := p ->> 'discount_type';
  v_value numeric := nullif(p ->> 'discount_value', '')::numeric;
  v_max numeric := nullif(p ->> 'max_discount', '')::numeric;
  v_starts timestamptz := coalesce(nullif(p ->> 'starts_at', '')::timestamptz, now());
  v_expires timestamptz := nullif(p ->> 'expires_at', '')::timestamptz;
  v_audience text := p ->> 'audience';
  v_send_at timestamptz := nullif(p ->> 'send_at', '')::timestamptz;
  v_contacts text[];
  v_existing public.voucher_campaigns;
  v_row public.voucher_campaigns;
begin
  perform public.voucher_admin_guard();

  if v_id is not null then
    select * into v_existing from public.voucher_campaigns where id = v_id for update;
    if not found then
      raise exception 'voucher_not_found' using errcode = '22023';
    end if;
    if v_existing.status in ('processing', 'sent') then
      raise exception 'voucher_already_sent' using errcode = '22023';
    end if;
  end if;

  if v_code !~ '^[A-Z0-9]{4,20}$' then
    raise exception 'invalid_code' using errcode = '22023';
  end if;
  if exists (select 1 from public.voucher_campaigns where code = v_code and id is distinct from v_id) then
    raise exception 'code_taken' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p ->> 'name', ''))) not between 1 and 80 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if coalesce(p ->> 'market', 'VN') not in ('VN', 'US', 'MALAY') then
    raise exception 'invalid_market' using errcode = '22023';
  end if;
  if v_type not in ('amount', 'percent') or v_value is null or v_value <= 0
     or (v_type = 'percent' and v_value > 100) or (v_max is not null and v_max <= 0) then
    raise exception 'invalid_discount' using errcode = '22023';
  end if;
  if v_expires is null or v_expires <= v_starts or v_expires <= now() then
    raise exception 'invalid_window' using errcode = '22023';
  end if;
  if v_audience not in ('all', 'unactivated', 'activated', 'never_ordered', 'contacts') then
    raise exception 'invalid_audience' using errcode = '22023';
  end if;
  select coalesce(array_agg(btrim(value)), '{}') into v_contacts
    from jsonb_array_elements_text(coalesce(p -> 'audience_contacts', '[]'::jsonb))
   where btrim(value) <> '';
  if v_audience = 'contacts' and coalesce(array_length(v_contacts, 1), 0) = 0 then
    raise exception 'invalid_contacts' using errcode = '22023';
  end if;
  if coalesce(array_length(v_contacts, 1), 0) > 2000 then
    raise exception 'invalid_contacts' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p ->> 'title', ''))) not between 1 and 120
     or length(btrim(coalesce(p ->> 'body', ''))) not between 1 and 500 then
    raise exception 'invalid_copy' using errcode = '22023';
  end if;
  if v_send_at is not null and v_send_at > v_expires then
    raise exception 'invalid_send_at' using errcode = '22023';
  end if;

  insert into public.voucher_campaigns as c (
    id, code, name, market, discount_type, discount_value, max_discount,
    starts_at, expires_at, audience, audience_product_id, audience_contacts,
    title, body, title_en, body_en, title_ms, body_ms, destination,
    send_at, status, enabled, created_by, updated_by, updated_at
  ) values (
    coalesce(v_id, gen_random_uuid()), v_code, btrim(p ->> 'name'), coalesce(p ->> 'market', 'VN'),
    v_type, v_value, case when v_type = 'percent' then v_max else null end,
    v_starts, v_expires, v_audience,
    case when v_audience = 'activated' then nullif(btrim(coalesce(p ->> 'audience_product_id', '')), '') else null end,
    case when v_audience = 'contacts' then v_contacts else '{}' end,
    btrim(p ->> 'title'), btrim(p ->> 'body'),
    nullif(btrim(coalesce(p ->> 'title_en', '')), ''), nullif(btrim(coalesce(p ->> 'body_en', '')), ''),
    nullif(btrim(coalesce(p ->> 'title_ms', '')), ''), nullif(btrim(coalesce(p ->> 'body_ms', '')), ''),
    coalesce(nullif(p ->> 'destination', ''), 'store'),
    v_send_at, case when v_send_at is null then 'draft' else 'scheduled' end,
    coalesce((p ->> 'enabled')::boolean, true), auth.uid(), auth.uid(), now()
  )
  on conflict (id) do update set
    code = excluded.code,
    name = excluded.name,
    market = excluded.market,
    discount_type = excluded.discount_type,
    discount_value = excluded.discount_value,
    max_discount = excluded.max_discount,
    starts_at = excluded.starts_at,
    expires_at = excluded.expires_at,
    audience = excluded.audience,
    audience_product_id = excluded.audience_product_id,
    audience_contacts = excluded.audience_contacts,
    title = excluded.title,
    body = excluded.body,
    title_en = excluded.title_en,
    body_en = excluded.body_en,
    title_ms = excluded.title_ms,
    body_ms = excluded.body_ms,
    destination = excluded.destination,
    send_at = excluded.send_at,
    status = excluded.status,
    enabled = excluded.enabled,
    updated_by = auth.uid(),
    updated_at = now()
  returning * into v_row;
  return v_row;
end;
$$;
revoke all on function public.staff_save_voucher_campaign(jsonb) from public, anon;
grant execute on function public.staff_save_voucher_campaign(jsonb) to authenticated;

-- Switched off, a code stops working at once — in the order form and in
-- place-app-order — while customers who already used it keep their orders.
create or replace function public.staff_set_voucher_campaign_enabled(p_id uuid, p_enabled boolean)
returns public.voucher_campaigns
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.voucher_campaigns;
begin
  perform public.voucher_admin_guard();
  update public.voucher_campaigns
     set enabled = p_enabled, updated_by = auth.uid(), updated_at = now()
   where id = p_id
  returning * into v_row;
  if not found then
    raise exception 'voucher_not_found' using errcode = '22023';
  end if;
  return v_row;
end;
$$;
revoke all on function public.staff_set_voucher_campaign_enabled(uuid, boolean) from public, anon;
grant execute on function public.staff_set_voucher_campaign_enabled(uuid, boolean) to authenticated;

-- A draft or a scheduled round that has not gone out can be deleted.
create or replace function public.staff_delete_voucher_campaign(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.voucher_admin_guard();
  delete from public.voucher_campaigns where id = p_id and status in ('draft', 'scheduled');
  if not found then
    raise exception 'voucher_already_sent' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.staff_delete_voucher_campaign(uuid) from public, anon;
grant execute on function public.staff_delete_voucher_campaign(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Sending (service role, from dispatch-upsell-campaigns)
-- ---------------------------------------------------------------------------

-- Grants the round to its audience as it stands now and writes each new
-- recipient's inbox row in their app language. Returns only the customers
-- granted by THIS call, with their copy, for the push: a re-run after a
-- failure pushes nobody twice.
create or replace function public.grant_voucher_campaign(p_id uuid)
returns table (user_id uuid, title text, body text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
-- The output columns share names with table columns (user_id, title, body);
-- inside the statements below a bare name always means the column.
declare
  c public.voucher_campaigns;
begin
  select * into c from public.voucher_campaigns where id = p_id;
  if not found then
    return;
  end if;

  return query
  with granted as (
    insert into public.voucher_grants (campaign_id, user_id)
    select c.id, a.user_id
      from public.voucher_audience(c.market, c.audience, c.audience_product_id, c.audience_contacts) a
    on conflict (campaign_id, user_id) do nothing
    returning voucher_grants.user_id
  ),
  msgs as (
    select g.user_id,
           case when pr.language = 'en' and (c.title_en is not null or c.body_en is not null) then coalesce(c.title_en, c.title)
                when pr.language = 'ms' and (c.title_ms is not null or c.body_ms is not null) then coalesce(c.title_ms, c.title)
                else c.title end as title,
           case when pr.language = 'en' and (c.title_en is not null or c.body_en is not null) then coalesce(c.body_en, c.body)
                when pr.language = 'ms' and (c.title_ms is not null or c.body_ms is not null) then coalesce(c.body_ms, c.body)
                else c.body end as body
      from granted g
      left join public.profiles pr on pr.id = g.user_id
  ),
  inbox as (
    insert into public.notifications (user_id, type, title, body, destination, actor_is_official)
    select msgs.user_id, 'ad', msgs.title, msgs.body, c.destination, true from msgs
    returning notifications.user_id
  )
  select msgs.user_id, msgs.title, msgs.body from msgs;
end;
$$;
revoke all on function public.grant_voucher_campaign(uuid) from public, anon, authenticated;
grant execute on function public.grant_voucher_campaign(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------

-- Whether p_user may spend p_code on an order in p_market right now, and
-- what it is worth. Shared by the order form (through check_voucher_code)
-- and place-app-order (before it writes the order).
create or replace function public.voucher_check_for(p_user uuid, p_code text, p_market text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c public.voucher_campaigns;
  g public.voucher_grants;
  v_has_grant boolean;
  v_review boolean;
begin
  select coalesce(account_type = 'review', false) into v_review from public.profiles where id = p_user;
  v_review := coalesce(v_review, false);

  select * into c from public.voucher_campaigns where code = upper(btrim(coalesce(p_code, '')));
  if not found or not c.enabled then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select * into g from public.voucher_grants where campaign_id = c.id and user_id = p_user;
  v_has_grant := found;
  -- Not given to this customer — or not sent yet. App Review accounts may
  -- use any live code.
  if not v_has_grant and not v_review then
    return jsonb_build_object('ok', false, 'reason', 'not_eligible');
  end if;
  if v_has_grant and g.status = 'used' then
    return jsonb_build_object('ok', false, 'reason', 'used');
  end if;
  if now() < c.starts_at then
    return jsonb_build_object('ok', false, 'reason', 'not_started');
  end if;
  if now() >= c.expires_at then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;
  if p_market is not null and c.market <> p_market then
    return jsonb_build_object('ok', false, 'reason', 'wrong_market');
  end if;
  return jsonb_build_object(
    'ok', true,
    'code', c.code,
    'market', c.market,
    'discount_type', c.discount_type,
    'discount_value', c.discount_value,
    'max_discount', c.max_discount,
    'expires_at', c.expires_at
  );
end;
$$;
revoke all on function public.voucher_check_for(uuid, text, text) from public, anon, authenticated;
grant execute on function public.voucher_check_for(uuid, text, text) to service_role;

create or replace function public.check_voucher_code(p_code text, p_market text default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when auth.uid() is null
    then jsonb_build_object('ok', false, 'reason', 'not_found')
    else public.voucher_check_for(auth.uid(), p_code, p_market)
  end;
$$;
revoke all on function public.check_voucher_code(text, text) from public, anon;
grant execute on function public.check_voucher_code(text, text) to authenticated;

-- The caller's vouchers they can still spend, soonest to expire first — the
-- order form offers them as one tap.
create or replace function public.my_vouchers()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'code', c.code,
    'market', c.market,
    'discount_type', c.discount_type,
    'discount_value', c.discount_value,
    'max_discount', c.max_discount,
    'expires_at', c.expires_at
  ) order by c.expires_at), '[]'::jsonb)
  from public.voucher_grants g
  join public.voucher_campaigns c on c.id = g.campaign_id
  where g.user_id = auth.uid()
    and g.status = 'available'
    and c.enabled
    and now() >= c.starts_at
    and now() < c.expires_at;
$$;
revoke all on function public.my_vouchers() from public, anon;
grant execute on function public.my_vouchers() to authenticated;

-- Spends p_code on an order that place-app-order has just written. Locks the
-- order and the grant; on success the order's total drops by the discount
-- and the grant is marked used with it. Anything else changes nothing.
create or replace function public.apply_gift_voucher_to_order(p_order uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.app_orders;
  c public.voucher_campaigns;
  g public.voucher_grants;
  v_check jsonb;
  v_discount numeric;
begin
  select * into o from public.app_orders where id = p_order for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_order');
  end if;
  if o.gift_voucher_id is not null then
    return jsonb_build_object('ok', true, 'discount', o.gift_voucher_discount, 'total', o.total_amount, 'code', o.gift_voucher_code);
  end if;

  v_check := public.voucher_check_for(o.user_id, p_code, o.market);
  if not coalesce((v_check ->> 'ok')::boolean, false) then
    return v_check;
  end if;
  select * into c from public.voucher_campaigns where code = v_check ->> 'code';

  -- An App Review account is granted the code the moment it spends it.
  insert into public.voucher_grants (campaign_id, user_id)
  values (c.id, o.user_id)
  on conflict (campaign_id, user_id) do nothing;

  select * into g from public.voucher_grants
   where campaign_id = c.id and user_id = o.user_id
   for update;
  if g.status <> 'available' then
    return jsonb_build_object('ok', false, 'reason', 'used');
  end if;

  v_discount := public.voucher_discount(c.discount_type, c.discount_value, c.max_discount, o.total_amount, o.market);
  update public.voucher_grants
     set status = 'used', used_order_id = o.id, used_at = now(), discount_amount = v_discount
   where id = g.id;
  update public.app_orders
     set gift_voucher_id = g.id, gift_voucher_code = c.code, gift_voucher_discount = v_discount,
         total_amount = o.total_amount - v_discount
   where id = o.id;
  return jsonb_build_object('ok', true, 'discount', v_discount, 'total', o.total_amount - v_discount, 'code', c.code);
end;
$$;
revoke all on function public.apply_gift_voucher_to_order(uuid, text) from public, anon, authenticated;
grant execute on function public.apply_gift_voucher_to_order(uuid, text) to service_role;

-- An order CSKH cancels gives its gift voucher back: the grant is available
-- again (until the round expires), the same as referral_on_order_status()
-- does for referral vouchers. The order keeps gift_voucher_* as the record of
-- what it had taken off.
create or replace function public.gift_voucher_on_order_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' and new.gift_voucher_id is not null then
    update public.voucher_grants
       set status = 'available', used_order_id = null, used_at = null, discount_amount = null
     where id = new.gift_voucher_id and status = 'used' and used_order_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.gift_voucher_on_order_cancel() from public, anon, authenticated;

drop trigger if exists gift_voucher_on_order_cancel on public.app_orders;
create trigger gift_voucher_on_order_cancel
  after update of status on public.app_orders
  for each row execute function public.gift_voucher_on_order_cancel();
