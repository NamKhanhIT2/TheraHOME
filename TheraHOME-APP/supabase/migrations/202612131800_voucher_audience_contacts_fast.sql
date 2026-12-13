-- voucher_audience('contacts') was too slow to send a real list.
--
-- The 'contacts' branch tested every listed contact against every profile with
-- correlated subqueries into auth.users, user_access_contacts and app_orders:
-- one subquery per (profile, contact) pair. The first big round, GOI50 on
-- 2026-12-13 (308 email addresses), took 8.4 s to work out its audience.
-- dispatch-upsell-campaigns calls grant_voucher_campaign through PostgREST,
-- whose role has statement_timeout = 8s, so the grant was cancelled on every
-- cron run: the round was claimed, put back to 'scheduled', and nobody got
-- anything. Every earlier contacts round had a single contact, which is why
-- nobody noticed.
--
-- Same rule, same result, written as one pass over each source joined to the
-- contact keys: 308 users, identical set, 129 ms. The other audiences are
-- copied unchanged.

create or replace function public.voucher_audience(p_market text, p_audience text, p_product text, p_contacts text[])
 returns table(user_id uuid)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with keys as (
    select distinct public.voucher_contact_key(c) as k
      from unnest(coalesce(p_contacts, '{}'::text[])) as c
  ),
  -- Every account a listed contact belongs to, by any of the five places a
  -- contact is kept. Empty unless the audience is 'contacts' (no keys).
  contact_users as (
    select p.id from public.profiles p join keys on keys.k = public.voucher_contact_key(p.email)
    union select p.id from public.profiles p join keys on keys.k = public.voucher_contact_key(p.phone)
    union select au.id from auth.users au join keys on keys.k = public.voucher_contact_key(au.email)
    union select uac.user_id from public.user_access_contacts uac join keys on keys.k = public.voucher_contact_key(uac.normalized_value)
    union select o.user_id from public.app_orders o join keys on keys.k = public.voucher_contact_key(o.phone_digits)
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
     when 'contacts' then c.id in (select contact_users.id from contact_users)
     else false
   end;
$function$;
