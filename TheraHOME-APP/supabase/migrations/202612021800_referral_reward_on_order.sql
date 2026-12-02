-- Referral v3 (owner, 2026-12-02): the sharer's purchase reward comes the
-- moment the friend PLACES an in-app order, not when it is delivered, and
-- the double voucher is usable straight away (no 14-day wait).
--
-- What changes:
--   * apply_referral_to_order: a referred customer's first in-app order
--     grants the sharer's choice immediately (after the same-phone check).
--   * grant_referral_purchase_reward: vouchers available from now().
--   * Order cancelled: if the sharer has not used or chosen the gift yet,
--     the reward is taken back and the friend's next order can earn it
--     again. Already spent or gifted, it stays, and the referral is closed.
--   * Friendlier notification wording; gift label reads as a phrase.

update public.app_config set value_vi = 'bộ miếng dán nóng + gel' where key = 'referral_gift_label';

create or replace function public.grant_referral_purchase_reward(p_referral uuid, p_note text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r record;
  v_month int;
  v_dev numeric := public.referral_config_amount('referral_order_device_vnd');
  v_acc numeric := public.referral_config_amount('referral_order_accessory_vnd');
  v_gift text := coalesce((select value_vi from public.app_config where key = 'referral_gift_label'), 'bộ miếng dán nóng + gel');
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
  values (r.referrer_id, r.id, 'order', v_dev, v_dev, v_acc, 'VN', now(), now() + interval '180 days', 'choice')
  on conflict (referral_id, kind) do nothing;

  select nullif(split_part(trim(coalesce(full_name, '')), ' ', -1), '') into v_name
    from public.profiles where id = r.referred_id;
  insert into public.notifications (user_id, type, title, body, destination, actor_is_official)
  values (r.referrer_id, 'ad',
    coalesce(v_name, 'Bạn bè của bạn') ||
      case when p_note = 'device_activated' then ' đã mua máy, chọn quà cho bạn nhé 🎁' else ' vừa đặt hàng, chọn quà cho bạn nhé 🎁' end,
    'Vào Hồ sơ → Mời bạn bè để chọn voucher ' || public.vnd(v_dev) || ' (máy/combo) hoặc ' || public.vnd(v_acc) ||
      ' (gối, miếng dán), hoặc nhận ' || v_gift || '.',
    'home', true);
end;
$$;
revoke all on function public.grant_referral_purchase_reward(uuid, text) from public, anon, authenticated;

-- Join notification wording (the rest of referral_on_signin is unchanged).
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
  if v_first is not null and v_first <> v_user then
    return jsonb_build_object('status', 'device_used');
  end if;

  insert into public.referrals (referrer_id, referred_id, code, source, device_id)
  values (v_referrer, v_user, v_code, v_source, v_device)
  returning id into v_referral;

  select nullif(split_part(trim(coalesce(full_name, '')), ' ', -1), '') into v_name
    from public.profiles where id = v_user;

  select count(*) into v_month from public.referral_vouchers
   where user_id = v_referrer and kind = 'join' and created_at >= date_trunc('month', now());
  if v_month < 10 and v_dev > 0 then
    insert into public.referral_vouchers (user_id, referral_id, kind, amount, amount_device, amount_accessory, market, available_from, expires_at, status)
    values (v_referrer, v_referral, 'join', v_dev, v_dev, v_acc, 'VN', now(), now() + interval '180 days', 'pending');
    insert into public.notifications (user_id, type, title, body, destination, actor_is_official)
    values (v_referrer, 'ad',
      coalesce(v_name, 'Bạn bè của bạn') || ' vừa tải app qua link của bạn 🎉',
      'Bạn được tặng voucher ' || public.vnd(v_dev) || ' khi mua máy/combo hoặc ' || public.vnd(v_acc) ||
        ' khi mua gối, miếng dán. Nếu bạn ấy đặt hàng, bạn còn được chọn thêm quà.',
      'home', true);
  else
    insert into public.notifications (user_id, type, title, body, destination, actor_is_official)
    values (v_referrer, 'ad',
      coalesce(v_name, 'Bạn bè của bạn') || ' vừa tải app qua link của bạn 🎉',
      'Nếu bạn ấy đặt hàng, bạn sẽ được chọn voucher hoặc quà.',
      'home', true);
  end if;

  return jsonb_build_object('status', 'joined', 'source', v_source);
end;
$$;
revoke all on function public.referral_on_signin(text, text, text) from public, anon;
grant execute on function public.referral_on_signin(text, text, text) to authenticated;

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
  v_referrer_phone text;
begin
  select * into o from public.app_orders where id = p_order for update;
  if not found then
    return jsonb_build_object('referral_discount', 0, 'voucher_discount', 0, 'total', 0);
  end if;
  if o.referral_id is not null or o.voucher_id is not null then
    return jsonb_build_object('referral_discount', o.referral_discount, 'voucher_discount', o.voucher_discount, 'total', o.total_amount);
  end if;
  v_total := o.total_amount;

  -- A referred customer's first in-app order: the sharer is rewarded now,
  -- unless the order carries the sharer's own phone number.
  select * into r from public.referrals
   where referred_id = o.user_id and status = 'joined' and order_id is null for update;
  if r.id is not null then
    update public.referrals set status = 'ordered', order_id = o.id, updated_at = now() where id = r.id;
    update public.app_orders set referral_id = r.id where id = o.id;
    select regexp_replace(coalesce(phone, ''), '\D', '', 'g') into v_referrer_phone from public.profiles where id = r.referrer_id;
    if (v_referrer_phone <> '' and right(v_referrer_phone, 9) = right(o.phone_digits, 9))
       or exists (select 1 from public.app_orders x where x.user_id = r.referrer_id and right(x.phone_digits, 9) = right(o.phone_digits, 9)) then
      update public.referrals set status = 'void', note = 'same_phone_as_referrer', updated_at = now() where id = r.id;
    else
      perform public.grant_referral_purchase_reward(r.id, 'in_app_order_placed');
    end if;
  end if;

  -- The buyer's own voucher, priced by what is bought: the main category
  -- (device, combo) or anything else (pillow, heat patch). One per order.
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

create or replace function public.referral_on_order_status()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  r record;
  v_reward record;
begin
  if new.status is not distinct from old.status or new.status <> 'cancelled' then return new; end if;

  -- A voucher spent on a cancelled order goes back to its owner.
  if new.voucher_id is not null then
    update public.referral_vouchers set status = 'pending', used_order_id = null, used_at = null
     where id = new.voucher_id and status = 'used';
  end if;

  -- The friend's order that earned the sharer a reward was cancelled.
  select * into r from public.referrals where order_id = new.id;
  if r.id is null then return new; end if;
  select * into v_reward from public.referral_vouchers where referral_id = r.id and kind = 'order';
  if v_reward.id is null or v_reward.status in ('choice', 'pending') then
    -- Not spent yet: take it back; the friend's next order can earn it again.
    delete from public.referral_vouchers where referral_id = r.id and kind = 'order';
    update public.referrals set status = 'joined', order_id = null, note = null, updated_at = now() where id = r.id;
  else
    update public.referrals set status = 'void', note = 'order_cancelled_after_reward_spent', updated_at = now() where id = r.id;
  end if;
  return new;
end;
$$;
