-- Vouchers granted when a customer activates their device (owner,
-- 2026-12-11): "bắn noti đến các tài khoản đã tải app nhưng chưa kích hoạt,
-- sau khi kích hoạt sẽ nhận được voucher 100k với đơn có máy, 50k với gối và
-- 20k với miếng dán".
--
-- A voucher round normally grants at send time, to an audience worked out
-- then (202612102330). A round with audience 'on_activation' grants nobody
-- when it is sent (voucher_audience() has no branch for it, so its CASE falls
-- to false); instead every live 'on_activation' round of the customer's market
-- is granted the moment their FIRST device activation lands in user_programs,
-- with one inbox row per voucher, exactly like a sent round's. The offer
-- itself is announced separately, by an ordinary upsell push to
-- 'unactivated:VN' (dispatch-upsell-campaigns), because an inbox row tied to a
-- voucher the customer does not hold yet would open an empty voucher card.
--
-- "First activation": a customer whose user_programs had no row before this
-- statement. Later rows — a second device, or a new catalog product
-- provisioned to everyone who already claimed (provision_new_product_for_
-- claimed_users) — grant nothing, so existing owners are never swept in.
-- Normal accounts only; App Review accounts may already use any live code.
--
-- The grant never blocks an activation: any error inside it is swallowed
-- with a warning, and the customer keeps their roadmap.

alter table public.voucher_campaigns drop constraint if exists voucher_campaigns_audience_check;
alter table public.voucher_campaigns add constraint voucher_campaigns_audience_check
  check (audience in ('all', 'unactivated', 'activated', 'never_ordered', 'contacts', 'on_activation'));

-- The console's save, unchanged except that it accepts the new audience.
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
  if v_audience not in ('all', 'unactivated', 'activated', 'never_ordered', 'contacts', 'on_activation') then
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

-- Grants p_user every live 'on_activation' round of their market, writes the
-- inbox rows, and returns how many vouchers were new.
create or replace function public.grant_activation_vouchers(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  pr public.profiles;
  v_count integer := 0;
begin
  select * into pr from public.profiles where id = p_user;
  if not found or pr.deleted_at is not null or pr.account_type <> 'normal' then
    return 0;
  end if;

  with live as (
    select c.*
      from public.voucher_campaigns c
     where c.audience = 'on_activation'
       and c.enabled
       and now() >= c.starts_at
       and now() < c.expires_at
       and c.market = coalesce(pr.country, 'VN')
  ),
  granted as (
    insert into public.voucher_grants (campaign_id, user_id)
    select live.id, p_user from live
    on conflict (campaign_id, user_id) do nothing
    returning voucher_grants.campaign_id
  ),
  inbox as (
    insert into public.notifications (user_id, type, title, body, destination, actor_is_official, voucher_campaign_id)
    select p_user, 'ad',
           case when pr.language = 'en' and (l.title_en is not null or l.body_en is not null) then coalesce(l.title_en, l.title)
                when pr.language = 'ms' and (l.title_ms is not null or l.body_ms is not null) then coalesce(l.title_ms, l.title)
                else l.title end,
           case when pr.language = 'en' and (l.title_en is not null or l.body_en is not null) then coalesce(l.body_en, l.body)
                when pr.language = 'ms' and (l.title_ms is not null or l.body_ms is not null) then coalesce(l.body_ms, l.body)
                else l.body end,
           l.destination, true, l.id
      from granted g
      join live l on l.id = g.campaign_id
    returning 1
  )
  select count(*) into v_count from inbox;

  if v_count > 0 then
    update public.voucher_campaigns c
       set recipient_count = (select count(*) from public.voucher_grants g where g.campaign_id = c.id)
     where c.audience = 'on_activation'
       and c.id in (select g.campaign_id from public.voucher_grants g where g.user_id = p_user);
  end if;
  return v_count;
end;
$$;
revoke all on function public.grant_activation_vouchers(uuid) from public, anon, authenticated;

create or replace function public.voucher_grants_on_first_activation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    perform public.grant_activation_vouchers(f.user_id)
       from (select distinct i.user_id
               from inserted i
              where not exists (
                select 1 from public.user_programs up
                 where up.user_id = i.user_id
                   and up.id not in (select id from inserted)
              )) f;
  exception when others then
    raise warning 'activation vouchers skipped: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.voucher_grants_on_first_activation() from public, anon, authenticated;

drop trigger if exists voucher_grants_on_first_activation on public.user_programs;
create trigger voucher_grants_on_first_activation
  after insert on public.user_programs
  referencing new table as inserted
  for each statement execute function public.voucher_grants_on_first_activation();
