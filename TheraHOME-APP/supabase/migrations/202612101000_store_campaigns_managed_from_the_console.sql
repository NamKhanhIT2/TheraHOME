-- Store campaigns become editable from the CSKH console (owner, 2026-12-10:
-- "làm thêm 1 mục trên web cskh có thể quản lý được popup quà tặng như: chỉnh
-- sửa đc nội dung, vị trí hiển thị, hiển thị bao nhiêu ngày, bật tắt...").
--
-- What already reaches every installed app the moment a row changes, because
-- 1.0.7 reads these columns straight from this table: the popup copy, the
-- picture, the campaign name, the items and their prices, and the window
-- (starts_at / ends_at, i.e. "how many days"). The switch below joins them:
-- RLS hides a switched-off row, so 1.0.7 simply finds no live campaign.
--
-- What needs the app to read new columns (an update or a build): WHERE the
-- popup shows. show_store_popup / show_store_tag / show_roadmap /
-- roadmap_from_day default to what 1.0.7 does unconditionally, so an app
-- that does not read them behaves exactly as if they were left alone.

alter table public.store_campaigns
  add column if not exists enabled boolean not null default true,
  -- The popup each time the Store tab is opened.
  add column if not exists show_store_popup boolean not null default true,
  -- The red tag beside "−50%" on a covered product, which opens the popup.
  add column if not exists show_store_tag boolean not null default true,
  -- The popup on the Roadmap tab, once per person per campaign, from the
  -- given program day on.
  add column if not exists show_roadmap boolean not null default true,
  add column if not exists roadmap_from_day smallint not null default 3,
  add column if not exists updated_by uuid references auth.users (id) on delete set null;

alter table public.store_campaigns drop constraint if exists store_campaigns_roadmap_from_day;
alter table public.store_campaigns
  add constraint store_campaigns_roadmap_from_day check (roadmap_from_day between 1 and 60);

-- Switched off = gone for everyone, staff phones included. The console reads
-- every row through staff_store_campaigns() instead, so this policy never
-- has to make an exception for staff.
drop policy if exists "signed-in users read store campaigns" on public.store_campaigns;
drop policy if exists "signed-in users read enabled store campaigns" on public.store_campaigns;
create policy "signed-in users read enabled store campaigns"
  on public.store_campaigns for select
  to authenticated
  using (enabled);

-- ---------------------------------------------------------------------------
-- Console access: admin or cskh, through SECURITY DEFINER functions. There
-- is still no write policy on the table itself.
-- ---------------------------------------------------------------------------

create or replace function public.store_campaign_staff_guard()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (('admin' = any (public.current_web_roles())) or ('cskh' = any (public.current_web_roles()))) then
    raise exception 'store_campaign_staff_only' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.store_campaign_staff_guard() from public, anon;
grant execute on function public.store_campaign_staff_guard() to authenticated;

create or replace function public.staff_store_campaigns()
returns setof public.store_campaigns
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.store_campaign_staff_guard();
  return query
    select * from public.store_campaigns
    order by starts_at desc, id;
end;
$$;

revoke all on function public.staff_store_campaigns() from public, anon;
grant execute on function public.staff_store_campaigns() to authenticated;

-- Creates or replaces one campaign. `p` carries every column the console
-- edits (snake_case, as stored); the row is validated as a whole so a half
-- edit can never reach a phone. Prices are not compared with the list price
-- here: store_items.price_text is display text, and place-app-order already
-- refuses (409 campaign_not_active) any campaign price that is not below the
-- list price it parses. The console warns about that before saving.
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
    if v_item_id is null or v_item_id = any (v_seen) then
      raise exception 'invalid_items' using errcode = '22023';
    end if;
    if not exists (select 1 from public.store_items where id = v_item_id and market = v_market) then
      raise exception 'unknown_item:%', v_item_id using errcode = '22023';
    end if;
    if v_price is null or v_price <= 0 then
      raise exception 'invalid_price:%', v_item_id using errcode = '22023';
    end if;
    v_seen := v_seen || v_item_id;
    v_clean := v_clean || jsonb_build_array(jsonb_build_object(
      'item_id', v_item_id,
      'price', v_price,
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

create or replace function public.staff_set_store_campaign_enabled(p_id text, p_enabled boolean)
returns public.store_campaigns
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.store_campaigns;
begin
  perform public.store_campaign_staff_guard();
  update public.store_campaigns
     set enabled = p_enabled, updated_at = now(), updated_by = auth.uid()
   where id = p_id
  returning * into v_row;
  if v_row.id is null then
    raise exception 'campaign_not_found' using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

revoke all on function public.staff_set_store_campaign_enabled(text, boolean) from public, anon;
grant execute on function public.staff_set_store_campaign_enabled(text, boolean) to authenticated;

-- Popup pictures: admin or cskh may add files under campaigns/ in the
-- existing public store-images bucket (product pictures stay admin-only).
-- Uploads never overwrite (the console names each file by time), so no
-- update or delete policy is needed.
drop policy if exists "staff upload campaign images" on storage.objects;
create policy "staff upload campaign images"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'store-images'
  and (storage.foldername(name))[1] = 'campaigns'
  and (('admin' = any (public.current_web_roles())) or ('cskh' = any (public.current_web_roles())))
);
