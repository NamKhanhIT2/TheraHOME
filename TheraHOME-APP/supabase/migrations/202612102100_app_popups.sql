-- Popups that greet a customer when they open the app (owner, 2026-12-10:
-- "khi người dùng vào app là cứ thấy banner/popup ... quảng cáo hiện lên ...
-- trên web có thể quản lý được phần này (cho vào tab popup đang có luôn)").
--
-- The kind of "in-app message" shopping and wallet apps show on launch: a
-- poster (one picture; tapping it opens the link) or a card (picture, title,
-- text and a button). Staff write them in the console's Popup tab; the app
-- (src/components/AppPopup.tsx) reads the live ones once per launch and shows
-- AT MOST ONE per launch, on Home: the highest priority one this customer is
-- due to see. Who is due is decided on the phone (market, activated or not,
-- and how often: once, once a day, or every launch), because those are facts
-- the phone already holds; the table only hides what is switched off or out
-- of its window.
--
-- Reaching customers needs an app that contains AppPopup.tsx: nothing before
-- this migration reads the table, so rows written here are inert on every
-- installed build until that code ships (OTA or build).

create table if not exists public.app_popups (
  id uuid primary key default gen_random_uuid(),
  -- Staff's own name for it; customers never see it.
  name text not null,
  enabled boolean not null default false,
  market text not null default 'VN',
  -- 'activated' = has at least one roadmap (user_programs row); the phone
  -- already loads that list on every launch.
  audience text not null default 'all',
  -- 'image': the picture alone, tapping it opens the link.
  -- 'card': picture (optional), title, text, button.
  layout text not null default 'image',
  image_url text,
  -- width / height of the picture, measured by the console on upload, so the
  -- phone can size the poster before the picture has downloaded.
  image_aspect numeric(5, 3),
  title text,
  body text,
  cta_label text,
  link_kind text not null default 'none',
  -- link_kind 'screen': a key the app maps to a route (AppPopup.tsx
  -- SCREEN_ROUTES); 'url': an https address opened in the in-app browser.
  link_target text,
  frequency text not null default 'once',
  -- Higher first when several are due on the same launch.
  priority smallint not null default 0,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint app_popups_market check (market in ('ALL', 'VN', 'US', 'MALAY')),
  constraint app_popups_audience check (audience in ('all', 'activated', 'not_activated')),
  constraint app_popups_layout check (layout in ('image', 'card')),
  constraint app_popups_link_kind check (link_kind in ('none', 'screen', 'url')),
  constraint app_popups_frequency check (frequency in ('once', 'daily', 'every_open')),
  constraint app_popups_window check (ends_at > starts_at),
  constraint app_popups_image_needed check (layout <> 'image' or image_url is not null),
  constraint app_popups_title_needed check (layout <> 'card' or title is not null),
  constraint app_popups_aspect check (image_aspect is null or image_aspect between 0.4 and 2.5)
);

alter table public.app_popups enable row level security;

-- Customers see only what is switched on and inside its window. Staff read
-- every row through staff_app_popups(); nobody writes the table directly.
drop policy if exists "signed-in users read live app popups" on public.app_popups;
create policy "signed-in users read live app popups"
  on public.app_popups for select
  to authenticated
  using (enabled and now() >= starts_at and now() < ends_at);

grant select on public.app_popups to authenticated;

-- One row per customer per popup: how often they were shown it and whether
-- they tapped it. Written only by record_app_popup_event(), read only by
-- staff_app_popups() — no policies, so no client can read anyone's row.
create table if not exists public.app_popup_views (
  popup_id uuid not null references public.app_popups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  views integer not null default 1,
  clicks integer not null default 0,
  primary key (popup_id, user_id)
);

alter table public.app_popup_views enable row level security;

create or replace function public.record_app_popup_event(p_popup_id uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null or p_kind not in ('view', 'click') then
    return;
  end if;
  if not exists (select 1 from public.app_popups where id = p_popup_id) then
    return;
  end if;
  if p_kind = 'view' then
    insert into public.app_popup_views (popup_id, user_id)
    values (p_popup_id, v_user)
    on conflict (popup_id, user_id) do update
      set views = public.app_popup_views.views + 1,
          last_seen_at = now();
  else
    insert into public.app_popup_views (popup_id, user_id, views, clicks)
    values (p_popup_id, v_user, 1, 1)
    on conflict (popup_id, user_id) do update
      set clicks = public.app_popup_views.clicks + 1;
  end if;
end;
$$;

revoke all on function public.record_app_popup_event(uuid, text) from public, anon;
grant execute on function public.record_app_popup_event(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Console: admin or cskh, the same guard as the gift popup
-- (202612101000_store_campaigns_managed_from_the_console.sql).
-- ---------------------------------------------------------------------------

-- Every popup with its numbers. Counted over ordinary customers only
-- (profiles.account_type = 'normal'): staff, testers and the App Review
-- accounts open the app far more than anyone and would swamp a small list.
create or replace function public.staff_app_popups()
returns setof jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.store_campaign_staff_guard();
  return query
    select to_jsonb(p) || jsonb_build_object(
      'viewers', coalesce(s.viewers, 0),
      'views', coalesce(s.views, 0),
      'clickers', coalesce(s.clickers, 0),
      'clicks', coalesce(s.clicks, 0)
    )
    from public.app_popups p
    left join lateral (
      select count(*) as viewers,
             sum(v.views) as views,
             count(*) filter (where v.clicks > 0) as clickers,
             sum(v.clicks) as clicks
        from public.app_popup_views v
        join public.profiles pr on pr.id = v.user_id
       where v.popup_id = p.id
         and pr.account_type = 'normal'
    ) s on true
    order by p.starts_at desc, p.created_at desc;
end;
$$;

revoke all on function public.staff_app_popups() from public, anon;
grant execute on function public.staff_app_popups() to authenticated;

-- Creates (no id, or an unknown one) or replaces one popup. Validated as a
-- whole so a half-edited popup can never reach a phone.
create or replace function public.staff_save_app_popup(p jsonb)
returns public.app_popups
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := nullif(btrim(coalesce(p ->> 'id', '')), '')::uuid;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_market text := coalesce(p ->> 'market', 'VN');
  v_audience text := coalesce(p ->> 'audience', 'all');
  v_layout text := coalesce(p ->> 'layout', 'image');
  v_image text := nullif(btrim(coalesce(p ->> 'image_url', '')), '');
  v_aspect numeric := nullif(p ->> 'image_aspect', '')::numeric;
  v_title text := nullif(btrim(coalesce(p ->> 'title', '')), '');
  v_body text := nullif(btrim(coalesce(p ->> 'body', '')), '');
  v_cta text := nullif(btrim(coalesce(p ->> 'cta_label', '')), '');
  v_link_kind text := coalesce(p ->> 'link_kind', 'none');
  v_link text := nullif(btrim(coalesce(p ->> 'link_target', '')), '');
  v_frequency text := coalesce(p ->> 'frequency', 'once');
  v_priority int := coalesce((p ->> 'priority')::int, 0);
  v_starts timestamptz := (p ->> 'starts_at')::timestamptz;
  v_ends timestamptz := (p ->> 'ends_at')::timestamptz;
  v_row public.app_popups;
begin
  perform public.store_campaign_staff_guard();

  if length(v_name) not between 1 and 80 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if v_market not in ('ALL', 'VN', 'US', 'MALAY') then
    raise exception 'invalid_market' using errcode = '22023';
  end if;
  if v_audience not in ('all', 'activated', 'not_activated') then
    raise exception 'invalid_audience' using errcode = '22023';
  end if;
  if v_layout not in ('image', 'card') then
    raise exception 'invalid_layout' using errcode = '22023';
  end if;
  if v_frequency not in ('once', 'daily', 'every_open') then
    raise exception 'invalid_frequency' using errcode = '22023';
  end if;
  if v_starts is null or v_ends is null or v_ends <= v_starts then
    raise exception 'invalid_window' using errcode = '22023';
  end if;
  if v_priority not between -100 and 100 then
    raise exception 'invalid_priority' using errcode = '22023';
  end if;
  if v_image is not null and v_image !~ '^https://' then
    raise exception 'invalid_image' using errcode = '22023';
  end if;
  if v_layout = 'image' and v_image is null then
    raise exception 'image_required' using errcode = '22023';
  end if;
  if v_aspect is not null and v_aspect not between 0.4 and 2.5 then
    v_aspect := null;
  end if;
  if v_layout = 'card' and (v_title is null or length(v_title) > 80) then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if length(coalesce(v_title, '')) > 80 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if length(coalesce(v_body, '')) > 300 then
    raise exception 'invalid_body' using errcode = '22023';
  end if;
  if length(coalesce(v_cta, '')) > 30 then
    raise exception 'invalid_cta' using errcode = '22023';
  end if;
  if v_link_kind = 'none' then
    v_link := null;
  elsif v_link_kind = 'screen' then
    if v_link is null or v_link not in (
      'home', 'roadmap', 'store', 'community', 'chat_ai', 'chat_human',
      'appointments', 'referral', 'activate', 'notifications'
    ) then
      raise exception 'invalid_screen' using errcode = '22023';
    end if;
  elsif v_link_kind = 'url' then
    if v_link is null or length(v_link) > 500 or v_link !~ '^https://[^[:space:]]+$' then
      raise exception 'invalid_url' using errcode = '22023';
    end if;
  else
    raise exception 'invalid_link_kind' using errcode = '22023';
  end if;
  -- A card that leads somewhere needs words on its button.
  if v_layout = 'card' and v_link_kind <> 'none' and v_cta is null then
    raise exception 'invalid_cta' using errcode = '22023';
  end if;

  insert into public.app_popups as a (
    id, name, enabled, market, audience, layout, image_url, image_aspect,
    title, body, cta_label, link_kind, link_target, frequency, priority,
    starts_at, ends_at, updated_at, updated_by
  ) values (
    coalesce(v_id, gen_random_uuid()), v_name,
    coalesce((p ->> 'enabled')::boolean, false),
    v_market, v_audience, v_layout, v_image, v_aspect,
    v_title, v_body, v_cta, v_link_kind, v_link, v_frequency, v_priority,
    v_starts, v_ends, now(), auth.uid()
  )
  on conflict (id) do update set
    name = excluded.name,
    enabled = excluded.enabled,
    market = excluded.market,
    audience = excluded.audience,
    layout = excluded.layout,
    image_url = excluded.image_url,
    image_aspect = excluded.image_aspect,
    title = excluded.title,
    body = excluded.body,
    cta_label = excluded.cta_label,
    link_kind = excluded.link_kind,
    link_target = excluded.link_target,
    frequency = excluded.frequency,
    priority = excluded.priority,
    starts_at = excluded.starts_at,
    ends_at = excluded.ends_at,
    updated_at = now(),
    updated_by = auth.uid()
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.staff_save_app_popup(jsonb) from public, anon;
grant execute on function public.staff_save_app_popup(jsonb) to authenticated;

create or replace function public.staff_set_app_popup_enabled(p_id uuid, p_enabled boolean)
returns public.app_popups
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.app_popups;
begin
  perform public.store_campaign_staff_guard();
  update public.app_popups
     set enabled = p_enabled, updated_at = now(), updated_by = auth.uid()
   where id = p_id
  returning * into v_row;
  if v_row.id is null then
    raise exception 'popup_not_found' using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

revoke all on function public.staff_set_app_popup_enabled(uuid, boolean) from public, anon;
grant execute on function public.staff_set_app_popup_enabled(uuid, boolean) to authenticated;

-- Deleting takes its numbers with it (app_popup_views cascades). The
-- picture stays in storage: uploads are never overwritten or deleted.
create or replace function public.staff_delete_app_popup(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.store_campaign_staff_guard();
  delete from public.app_popups where id = p_id;
end;
$$;

revoke all on function public.staff_delete_app_popup(uuid) from public, anon;
grant execute on function public.staff_delete_app_popup(uuid) to authenticated;

-- Pictures go under campaigns/popups/<id>/ in the public store-images
-- bucket, which the "staff upload campaign images" policy from
-- 202612101000 already opens to admin and cskh. No storage change needed.
