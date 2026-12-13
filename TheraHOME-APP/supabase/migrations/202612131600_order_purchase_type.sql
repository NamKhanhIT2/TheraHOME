-- Which kind of order a customer bought: the combo (machine + pillow), the
-- machine alone, or something else (owner, 2026-12-13).
--
-- Until now nothing recorded it. The Shopify webhook files every order under
-- `neck-plus` whatever was in the cart, and a contact CSKH types in by hand
-- (Messenger, Shopee, Zalo buyers) carries nothing but the number. So "who has
-- no pillow yet" — the people a pillow offer is for — could only be answered by
-- re-reading every order in Shopify one at a time.
--
-- From here on:
--   * the webhook stores the type on `orders` (worked out from line_items);
--   * the order's activation contacts copy it when they are queued;
--   * CSKH must pick one when adding a contact by hand (the console enforces
--     it; the column stays nullable because ~114 hand-added contacts predate
--     it and are filled in from the console as CSKH learns them).
--
-- Additive only: no RPC, return shape or error string the app reads changes,
-- so installed apps are unaffected.

alter table public.orders
  add column if not exists purchase_type text
    check (purchase_type in ('single', 'combo', 'other'));

comment on column public.orders.purchase_type is
  'single = machine alone, combo = machine + pillow (or the Combo product), other = anything else. Set by shopify-order-webhook from line_items; null = order predates 2026-12-13 and was not backfilled.';

alter table public.product_activation_contacts
  add column if not exists purchase_type text
    check (purchase_type in ('single', 'combo', 'other'));

comment on column public.product_activation_contacts.purchase_type is
  'What the customer bought: single / combo / other. Copied from the source order, or picked by CSKH when adding a contact by hand. Null = not known yet.';

-- The queueing function, unchanged except that both inserts carry the order's
-- purchase_type. The body is the live one (202609151000), read back with
-- pg_get_functiondef before editing.
create or replace function public.enqueue_order_activation_contacts(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order   record;
  v_note    text;
  v_phone   text;
  v_email   text;
  v_added   integer := 0;
  v_rows    integer;
begin
  select id, product_id, phone, email, activation_code, order_date, purchase_type
    into v_order
    from public.orders
   where id = p_order_id;
  if not found then
    return 0;
  end if;

  v_note := 'Đơn Shopify ' || coalesce(v_order.activation_code, '?')
         || ' · ' || to_char(v_order.order_date, 'DD/MM/YYYY');

  v_phone := public.normalize_phone_e164(coalesce(v_order.phone, ''), '84');
  if v_phone ~ '^\+[1-9][0-9]{6,14}$' then
    insert into public.product_activation_contacts
      (product_id, contact_type, contact_value, normalized_value, disabled, source_order_id, note, purchase_type)
    values
      (v_order.product_id, 'phone', v_phone, v_phone, true, v_order.id, v_note, v_order.purchase_type)
    on conflict (product_id, normalized_value) do nothing;
    get diagnostics v_rows = row_count;
    v_added := v_added + v_rows;
  end if;

  v_email := lower(btrim(coalesce(v_order.email, '')));
  if v_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    insert into public.product_activation_contacts
      (product_id, contact_type, contact_value, normalized_value, disabled, source_order_id, note, purchase_type)
    values
      (v_order.product_id, 'email', v_email, v_email, true, v_order.id, v_note, v_order.purchase_type)
    on conflict (product_id, normalized_value) do nothing;
    get diagnostics v_rows = row_count;
    v_added := v_added + v_rows;
  end if;

  return v_added;
end;
$$;

revoke all on function public.enqueue_order_activation_contacts(uuid) from public, anon, authenticated;

-- When an order's type is filled in later (the one-off backfill from Shopify,
-- or a correction), its contacts follow — but only where they are still
-- unknown, so a type CSKH set by hand is never overwritten.
create or replace function public.orders_purchase_type_to_contacts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.purchase_type is not null then
    update public.product_activation_contacts
       set purchase_type = new.purchase_type
     where source_order_id = new.id
       and purchase_type is null;
  end if;
  return new;
end;
$$;

revoke all on function public.orders_purchase_type_to_contacts() from public, anon, authenticated;

drop trigger if exists d_purchase_type_to_contacts on public.orders;
create trigger d_purchase_type_to_contacts
after update of purchase_type on public.orders
for each row
when (new.purchase_type is distinct from old.purchase_type)
execute function public.orders_purchase_type_to_contacts();
