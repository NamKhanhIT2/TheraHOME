-- Vouchers for chosen products, and a voucher card that tells the whole
-- story (owner, 2026-12-11). A test round "20.000đ khi mua miếng dán + gel"
-- showed three gaps:
--   * a code worked on every product, so "khi mua miếng dán + gel" was only
--     a wish, and the voucher card said "Dùng cho mọi sản phẩm" under it;
--   * the card had no way to the product: "Dùng ngay" closed it and left the
--     customer to find the item in the pager;
--   * the notification's own text (the ordering steps) was cut to two lines
--     in the inbox and shown nowhere else.
--
-- Here:
--   * voucher_campaigns.item_ids — the catalog items (store_items.id, in the
--     round's market) the code works on; empty = every product, as before.
--     A Quà Tết order counts as its catalog item: the app sends the base
--     item, and app_orders.store_item_id is that item.
--   * voucher_check_for() / check_voucher_code() take the item being
--     ordered and refuse another with 'wrong_item' (naming the right ones).
--     apply_gift_voucher_to_order() checks the order's own item, so the rule
--     holds even for a caller that does not pass one.
--   * my_vouchers() names the items, and carries the round's notification
--     title/body in the customer's language, for the card a voucher
--     notification opens.
--
-- Older app bundles call check_voucher_code(p_code, p_market) and the live
-- place-app-order calls voucher_check_for(p_user, p_code, p_market), both
-- by name: the new parameter has a default, and the old signatures are
-- dropped so neither call becomes ambiguous.

alter table public.voucher_campaigns
  add column if not exists item_ids text[] not null default '{}';

-- [{id, name}] for a list of catalog item ids, in the list's order. Items
-- deleted since are left out.
create or replace function public.voucher_items(p_ids text[])
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(jsonb_build_object('id', si.id, 'name', si.name) order by array_position(p_ids, si.id)),
    '[]'::jsonb
  )
  from public.store_items si
  where si.id = any (coalesce(p_ids, '{}'::text[]));
$$;
revoke all on function public.voucher_items(text[]) from public, anon, authenticated;

drop function if exists public.check_voucher_code(text, text);
drop function if exists public.voucher_check_for(uuid, text, text);

-- Whether p_user may spend p_code on p_item_id in p_market right now, and
-- what it is worth. p_item_id null skips the product rule (the order form
-- before a product is known); apply_gift_voucher_to_order() always passes
-- the order's item.
create function public.voucher_check_for(p_user uuid, p_code text, p_market text, p_item_id text default null)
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
  -- App Review accounts get through every rule (they must reach every
  -- screen); the product rule is one of them.
  if p_item_id is not null and cardinality(c.item_ids) > 0
     and not (p_item_id = any (c.item_ids)) and not v_review then
    return jsonb_build_object('ok', false, 'reason', 'wrong_item', 'items', public.voucher_items(c.item_ids));
  end if;
  return jsonb_build_object(
    'ok', true,
    'code', c.code,
    'market', c.market,
    'discount_type', c.discount_type,
    'discount_value', c.discount_value,
    'max_discount', c.max_discount,
    'expires_at', c.expires_at,
    'item_ids', to_jsonb(c.item_ids),
    'items', public.voucher_items(c.item_ids)
  );
end;
$$;
revoke all on function public.voucher_check_for(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.voucher_check_for(uuid, text, text, text) to service_role;

create function public.check_voucher_code(p_code text, p_market text default null, p_item_id text default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when auth.uid() is null
    then jsonb_build_object('ok', false, 'reason', 'not_found')
    else public.voucher_check_for(auth.uid(), p_code, p_market, p_item_id)
  end;
$$;
revoke all on function public.check_voucher_code(text, text, text) from public, anon;
grant execute on function public.check_voucher_code(text, text, text) to authenticated;

-- The caller's vouchers they can still spend, soonest to expire first: the
-- order form offers them as one tap, and the card a voucher notification
-- opens shows the round's own message (same language rule as
-- grant_voucher_campaign()).
create or replace function public.my_vouchers()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'campaign_id', c.id,
    'code', c.code,
    'market', c.market,
    'discount_type', c.discount_type,
    'discount_value', c.discount_value,
    'max_discount', c.max_discount,
    'expires_at', c.expires_at,
    'item_ids', to_jsonb(c.item_ids),
    'items', public.voucher_items(c.item_ids),
    'title', case
      when pr.language = 'en' and (c.title_en is not null or c.body_en is not null) then coalesce(c.title_en, c.title)
      when pr.language = 'ms' and (c.title_ms is not null or c.body_ms is not null) then coalesce(c.title_ms, c.title)
      else c.title end,
    'body', case
      when pr.language = 'en' and (c.title_en is not null or c.body_en is not null) then coalesce(c.body_en, c.body)
      when pr.language = 'ms' and (c.title_ms is not null or c.body_ms is not null) then coalesce(c.body_ms, c.body)
      else c.body end
  ) order by c.expires_at), '[]'::jsonb)
  from public.voucher_grants g
  join public.voucher_campaigns c on c.id = g.campaign_id
  left join public.profiles pr on pr.id = g.user_id
  where g.user_id = auth.uid()
    and g.status = 'available'
    and c.enabled
    and now() >= c.starts_at
    and now() < c.expires_at;
$$;
revoke all on function public.my_vouchers() from public, anon;
grant execute on function public.my_vouchers() to authenticated;

-- Spends a voucher on an order, under the order's row lock. The product rule
-- reads the order's own item, whatever the caller checked before.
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

  v_check := public.voucher_check_for(o.user_id, p_code, o.market, o.store_item_id);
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

-- The console's save, now with the products (`item_ids`, catalog ids of the
-- round's market; empty = every product).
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
  v_market text := coalesce(p ->> 'market', 'VN');
  v_contacts text[];
  v_items text[];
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
  if v_market not in ('VN', 'US', 'MALAY') then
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
  -- The products: catalog items of this market, each once.
  select coalesce(array_agg(distinct btrim(value)), '{}') into v_items
    from jsonb_array_elements_text(
      case when jsonb_typeof(p -> 'item_ids') = 'array' then p -> 'item_ids' else '[]'::jsonb end
    )
   where btrim(value) <> '';
  if exists (
    select 1 from unnest(v_items) as i(id)
     where not exists (select 1 from public.store_items si where si.id = i.id and si.market = v_market)
  ) then
    raise exception 'invalid_items' using errcode = '22023';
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
    starts_at, expires_at, audience, audience_product_id, audience_contacts, item_ids,
    title, body, title_en, body_en, title_ms, body_ms, destination,
    send_at, status, enabled, created_by, updated_by, updated_at
  ) values (
    coalesce(v_id, gen_random_uuid()), v_code, btrim(p ->> 'name'), v_market,
    v_type, v_value, case when v_type = 'percent' then v_max else null end,
    v_starts, v_expires, v_audience,
    case when v_audience = 'activated' then nullif(btrim(coalesce(p ->> 'audience_product_id', '')), '') else null end,
    case when v_audience = 'contacts' then v_contacts else '{}' end,
    v_items,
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
    item_ids = excluded.item_ids,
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
