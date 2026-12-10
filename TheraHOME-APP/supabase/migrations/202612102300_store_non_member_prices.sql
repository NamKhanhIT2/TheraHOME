-- Two prices in the in-app store (owner, 2026-12-10): a customer who has not
-- activated a device in the app ("chưa là thành viên") pays a little more
-- than a member, in the catalog and in a campaign such as Quà Tết.
--
--   * store_items.non_member_price — whole units of the market's currency;
--     null = the member price (list price less discount_percent) for
--     everyone, which is every item until the console sets one.
--   * store_campaigns.items[].non_member_price — the same for a campaign's
--     own price; null = the campaign price for everyone.
--
-- "Member" is decided in place-app-order and in the app's useStoreMember the
-- same way: at least one user_programs row, or an App Review account.
-- place-app-order only charges the non-member price to builds that send
-- pricing = 'tiered' — older builds show everyone the member price, and a
-- customer is always charged what their screen said.
--
-- Staff edit the catalog value in the console's Sản phẩm tab (direct table
-- write, existing staff policy) and the campaign value in the Popup tab,
-- through staff_save_store_campaign below.

alter table public.store_items
  add column if not exists non_member_price numeric;

alter table public.store_items
  drop constraint if exists store_items_non_member_price_positive;
alter table public.store_items
  add constraint store_items_non_member_price_positive
  check (non_member_price is null or non_member_price > 0);

comment on column public.store_items.non_member_price is
  'Price for customers with no user_programs row (not activated), whole units; null = member price for everyone. See 202612102300.';

-- Same function as 202612101000, plus non_member_price on each item.
create or replace function public.staff_save_store_campaign(p jsonb)
returns public.store_campaigns
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text := nullif(btrim(coalesce(p ->> 'id', '')), '');
  v_market text := p ->> 'market';
  v_starts timestamptz := (p ->> 'starts_at')::timestamptz;
  v_ends timestamptz := (p ->> 'ends_at')::timestamptz;
  v_items jsonb := coalesce(p -> 'items', '[]'::jsonb);
  v_entry jsonb;
  v_seen text[] := '{}';
  v_clean jsonb := '[]'::jsonb;
  v_item_id text;
  v_price numeric;
  v_guest numeric;
  v_row public.store_campaigns;
begin
  perform public.store_campaign_staff_guard();

  if v_id is null or v_id !~ '^[a-z0-9][a-z0-9-]{2,63}$' then
    raise exception 'invalid_campaign_id' using errcode = '22023';
  end if;
  if v_market is null or v_market not in ('VN', 'US', 'MALAY') then
    raise exception 'invalid_market' using errcode = '22023';
  end if;
  if v_starts is null or v_ends is null or v_ends <= v_starts then
    raise exception 'invalid_window' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p ->> 'price_label', ''))) not between 1 and 40 then
    raise exception 'invalid_price_label' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p ->> 'popup_title', ''))) not between 1 and 80 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p ->> 'popup_cta', ''))) not between 1 and 30 then
    raise exception 'invalid_cta' using errcode = '22023';
  end if;
  if coalesce((p ->> 'roadmap_from_day')::int, 3) not between 1 and 60 then
    raise exception 'invalid_roadmap_day' using errcode = '22023';
  end if;
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) not between 1 and 6 then
    raise exception 'invalid_items' using errcode = '22023';
  end if;

  for v_entry in select value from jsonb_array_elements(v_items) loop
    v_item_id := v_entry ->> 'item_id';
    v_price := (v_entry ->> 'price')::numeric;
    v_guest := nullif(btrim(coalesce(v_entry ->> 'non_member_price', '')), '')::numeric;
    if v_item_id is null or v_item_id = any (v_seen) then
      raise exception 'invalid_items' using errcode = '22023';
    end if;
    if not exists (select 1 from public.store_items where id = v_item_id and market = v_market) then
      raise exception 'unknown_item:%', v_item_id using errcode = '22023';
    end if;
    if v_price is null or v_price <= 0 then
      raise exception 'invalid_price:%', v_item_id using errcode = '22023';
    end if;
    if v_guest is not null and v_guest <= 0 then
      raise exception 'invalid_non_member_price:%', v_item_id using errcode = '22023';
    end if;
    v_seen := v_seen || v_item_id;
    v_clean := v_clean || jsonb_build_array(jsonb_build_object(
      'item_id', v_item_id,
      'price', v_price,
      'non_member_price', v_guest,
      'label', nullif(btrim(coalesce(v_entry ->> 'label', '')), ''),
      'tag', nullif(btrim(coalesce(v_entry ->> 'tag', '')), '')
    ));
  end loop;

  insert into public.store_campaigns as c (
    id, market, starts_at, ends_at, price_label, items,
    popup_eyebrow, popup_title, popup_body, popup_note, popup_cta, popup_image_url,
    enabled, show_store_popup, show_store_tag, show_roadmap, roadmap_from_day,
    updated_at, updated_by
  ) values (
    v_id, v_market, v_starts, v_ends, btrim(p ->> 'price_label'), v_clean,
    nullif(btrim(coalesce(p ->> 'popup_eyebrow', '')), ''),
    btrim(p ->> 'popup_title'),
    nullif(btrim(coalesce(p ->> 'popup_body', '')), ''),
    nullif(btrim(coalesce(p ->> 'popup_note', '')), ''),
    btrim(p ->> 'popup_cta'),
    nullif(btrim(coalesce(p ->> 'popup_image_url', '')), ''),
    coalesce((p ->> 'enabled')::boolean, true),
    coalesce((p ->> 'show_store_popup')::boolean, true),
    coalesce((p ->> 'show_store_tag')::boolean, true),
    coalesce((p ->> 'show_roadmap')::boolean, true),
    coalesce((p ->> 'roadmap_from_day')::smallint, 3),
    now(), auth.uid()
  )
  on conflict (id) do update set
    market = excluded.market,
    starts_at = excluded.starts_at,
    ends_at = excluded.ends_at,
    price_label = excluded.price_label,
    items = excluded.items,
    popup_eyebrow = excluded.popup_eyebrow,
    popup_title = excluded.popup_title,
    popup_body = excluded.popup_body,
    popup_note = excluded.popup_note,
    popup_cta = excluded.popup_cta,
    popup_image_url = excluded.popup_image_url,
    enabled = excluded.enabled,
    show_store_popup = excluded.show_store_popup,
    show_store_tag = excluded.show_store_tag,
    show_roadmap = excluded.show_roadmap,
    roadmap_from_day = excluded.roadmap_from_day,
    updated_at = now(),
    updated_by = auth.uid()
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.staff_save_store_campaign(jsonb) from public, anon;
grant execute on function public.staff_save_store_campaign(jsonb) to authenticated;

-- The first values (owner, 2026-12-10), VN only:
--   Máy TheraNECK+  catalog 890.000đ (members 845.000đ), Quà Tết 845.000đ (members 790.000đ)
--   Combo           catalog 1.390.000đ (members 1.245.000đ), Quà Tết 1.245.000đ (members 1.190.000đ)
update public.store_items set non_member_price = 890000 where id = 'neck-plus' and market = 'VN';
update public.store_items set non_member_price = 1390000 where id = 'item-1789442043284-vn' and market = 'VN';

update public.store_campaigns c
   set items = (
     select jsonb_agg(
       case e ->> 'item_id'
         when 'neck-plus' then e || jsonb_build_object('non_member_price', 845000)
         when 'item-1789442043284-vn' then e || jsonb_build_object('non_member_price', 1245000)
         else e
       end
       order by ord)
     from jsonb_array_elements(c.items) with ordinality as t(e, ord)
   ),
       updated_at = now()
 where c.id = 'tet-2027-vn';
