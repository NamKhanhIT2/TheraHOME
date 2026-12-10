-- A voucher notification opens the voucher (owner, 2026-12-10: tapping one
-- landed on the Store's Quà Tết popup, "chưa hợp lý lắm"). The app needs to
-- know which inbox rows are vouchers and which round each came from:
--   * notifications.voucher_campaign_id, written by grant_voucher_campaign()
--     (the push already carries `voucherCampaignId` in its data);
--   * my_vouchers() names each voucher's round (`campaign_id`), so the Store
--     can show the one the notification was about.
-- Older builds ignore both: they select their own column list and read the
-- jsonb keys they know, so this ships before the app update that reads it.
--
-- Also, from the review of the voucher work (2026-12-10):
--   * grant_voucher_campaign() returns ONE jsonb array instead of a set of
--     rows. PostgREST caps a set-returning RPC at its max-rows (1.000): past
--     that, every grant and inbox row was written but only 1.000 customers
--     came back to be pushed, and a re-run grants (and pushes) nobody.
--     dispatch-upsell-campaigns reads the same array shape either way.
--   * A cancelled order that CSKH re-opens takes its gift voucher back, or
--     is refused if the voucher has been spent on another order since. The
--     cancel trigger handed it back and nothing reversed that: one code,
--     two discounted orders.
--   * A referred customer's first order that uses a gift voucher still links
--     the referral (the sharer's reward), and only skips the customer's own
--     referral voucher (one voucher per order). place-app-order now calls
--     apply_referral_to_order() after a gift voucher too, so THIS MIGRATION
--     MUST BE APPLIED BEFORE that function is deployed, or the two vouchers
--     stack on one order.

alter table public.notifications
  add column if not exists voucher_campaign_id uuid
    references public.voucher_campaigns(id) on delete set null;

-- The rows already sent: a grant and its inbox row are written in the same
-- statement, so they share created_at.
update public.notifications n
   set voucher_campaign_id = g.campaign_id
  from public.voucher_grants g
 where n.voucher_campaign_id is null
   and n.type = 'ad'
   and n.user_id = g.user_id
   and n.created_at = g.created_at;

-- The return type changes, so the old function is dropped first.
drop function if exists public.grant_voucher_campaign(uuid);
create function public.grant_voucher_campaign(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.voucher_campaigns;
  v_out jsonb;
begin
  select * into c from public.voucher_campaigns where id = p_id;
  if not found then
    return '[]'::jsonb;
  end if;

  -- One statement: the grants, their inbox rows (same created_at) and the
  -- copy to push, for the customers granted on THIS call only.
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
    insert into public.notifications (user_id, type, title, body, destination, actor_is_official, voucher_campaign_id)
    select msgs.user_id, 'ad', msgs.title, msgs.body, c.destination, true, c.id from msgs
    returning notifications.user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('user_id', msgs.user_id, 'title', msgs.title, 'body', msgs.body)), '[]'::jsonb)
    into v_out
    from msgs;
  return v_out;
end;
$$;
revoke all on function public.grant_voucher_campaign(uuid) from public, anon, authenticated;
grant execute on function public.grant_voucher_campaign(uuid) to service_role;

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

-- Cancelled gives the gift voucher back (as before); re-opened takes it
-- again. If it went to another order in between, the re-open is refused and
-- the console shows this message: the order would otherwise keep a discount
-- the customer has already spent.
create or replace function public.gift_voucher_on_order_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.gift_voucher_id is null or new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'cancelled' then
    update public.voucher_grants
       set status = 'available', used_order_id = null, used_at = null, discount_amount = null
     where id = new.gift_voucher_id and status = 'used' and used_order_id = new.id;
  elsif old.status = 'cancelled' then
    update public.voucher_grants
       set status = 'used', used_order_id = new.id, used_at = now(), discount_amount = new.gift_voucher_discount
     where id = new.gift_voucher_id and status = 'available';
    if not found then
      raise exception 'Voucher % của đơn này đã được dùng cho đơn khác nên không mở lại được đơn. Hãy tạo đơn mới cho khách.', new.gift_voucher_code;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.gift_voucher_on_order_cancel() from public, anon, authenticated;

-- Same body as 202612021800_referral_reward_on_order.sql, plus one step: an
-- order that already carries a gift voucher links the referral (the sharer
-- is rewarded for the friend's first order) but takes none of the buyer's
-- own referral vouchers, which stay for the next order.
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

  -- One voucher per order: a gift voucher is already on it.
  if o.gift_voucher_id is not null then
    return jsonb_build_object('referral_discount', 0, 'voucher_discount', 0, 'total', v_total);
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
grant execute on function public.apply_referral_to_order(uuid) to service_role;
