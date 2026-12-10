-- A cancelled order that CSKH re-opens, referral side (review of 2026-12-10;
-- the gift-voucher side is in 202612110000_voucher_notifications_open_the_voucher.sql).
--
-- Cancelling hands back what the order spent (referral_on_order_status,
-- 202612021800): the buyer's own referral voucher goes back to 'pending', and
-- the sharer's reward is taken back (if not yet spent) with the referral
-- reopened for the friend's next order. Nothing reversed that when the order
-- left 'cancelled', so:
--   * the order kept its voucher discount while the voucher was spendable
--     again — one voucher, two discounted orders;
--   * the sharer lost the reward for an order that went ahead after all.
--
-- Re-opened, the order now
--   * takes its voucher again, or is REFUSED (the console shows the message)
--     when the voucher has been spent on another order or voided since;
--   * links the referral again and re-grants the sharer's reward, if the
--     referral is still waiting for a first order (the same-phone check as
--     apply_referral_to_order applies); a referral the friend's next order
--     already took is left alone;
--   * restores a referral that the cancel closed only because the reward had
--     already been spent ('order_cancelled_after_reward_spent').
--
-- The cancel branch is unchanged except that it now only hands back a
-- voucher that THIS order spent.

create or replace function public.referral_on_order_status()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  r record;
  v_reward record;
  v_referrer_phone text;
begin
  if new.status is not distinct from old.status then return new; end if;

  if new.status = 'cancelled' then
    -- A voucher spent on a cancelled order goes back to its owner.
    if new.voucher_id is not null then
      update public.referral_vouchers set status = 'pending', used_order_id = null, used_at = null
       where id = new.voucher_id and status = 'used' and used_order_id = new.id;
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
  end if;

  if old.status <> 'cancelled' then return new; end if;

  -- Re-opened. The buyer's own voucher first: refusing here undoes the whole
  -- status change, so nothing below runs either.
  if new.voucher_id is not null then
    update public.referral_vouchers set status = 'used', used_order_id = new.id, used_at = now()
     where id = new.voucher_id and status = 'pending';
    if not found then
      raise exception 'Voucher giới thiệu của đơn này đã được dùng cho đơn khác hoặc không còn hiệu lực nên không mở lại được đơn. Hãy tạo đơn mới cho khách.';
    end if;
  end if;

  if new.referral_id is null then return new; end if;
  select * into r from public.referrals where id = new.referral_id for update;
  if r.id is null then return new; end if;

  if r.status = 'void' and r.note = 'order_cancelled_after_reward_spent' and r.order_id = new.id then
    update public.referrals set status = 'delivered', note = 'order_reopened', updated_at = now() where id = r.id;
  elsif r.status = 'joined' and r.order_id is null then
    update public.referrals set status = 'ordered', order_id = new.id, updated_at = now() where id = r.id;
    select regexp_replace(coalesce(phone, ''), '\D', '', 'g') into v_referrer_phone from public.profiles where id = r.referrer_id;
    if (v_referrer_phone <> '' and right(v_referrer_phone, 9) = right(new.phone_digits, 9))
       or exists (select 1 from public.app_orders x where x.user_id = r.referrer_id and right(x.phone_digits, 9) = right(new.phone_digits, 9)) then
      update public.referrals set status = 'void', note = 'same_phone_as_referrer', updated_at = now() where id = r.id;
    else
      perform public.grant_referral_purchase_reward(r.id, 'in_app_order_reopened');
    end if;
  end if;
  return new;
end;
$$;
