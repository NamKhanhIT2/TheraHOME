-- Kich hoat app bang MA DON SAN (Shopee / TikTok), 2026-12-13.
--
-- Vi sao can: Shopee KHONG tra so dien thoai that cua khach (do thuc te tu
-- Pancake POS: bill_phone_number = '0***'), nen kich hoat bang SDT la bat kha
-- thi voi don Shopee. Ma don la duong duy nhat.
--
-- Loi dang co trong production truoc ban va nay: cung mot doan logic
-- "khong co @ thi la so dien thoai" nam o BON noi, va ca bon deu bop meo ma
-- don. Do duoc tren production hom nay:
--     '251231EXAMPLE1'      -> '+84251231'              <- LOT IM LANG, so gia
--     '576000000000000000'  -> '+84576000000000000000'  <- bao loi invalid
-- Truong hop dau nguy hiem hon: no tao mot "so dien thoai" gia, co the trung
-- so that cua mot khach khac.
--
-- Ban va nay dung MOT ham phan loai chung (activation_contact_candidates) cho
-- moi noi, thay vi bon ban sao.

-- 1) Ham phan loai dung chung ------------------------------------------------
--
-- Tra ve cac ung vien theo THU TU UU TIEN. Mot chuoi toan so co the vua la so
-- dien thoai vua la ma don, nen ham tra ve ca hai va de noi goi quyet dinh
-- bang cach tra trong du lieu that, khong doan theo hinh dang.
create or replace function public.activation_contact_candidates(p_input text)
returns table (contact_type text, normalized_value text)
language plpgsql
immutable
set search_path to ''
as $$
declare
  v_value text := btrim(coalesce(p_input, ''));
  v_phone text;
  v_code  text;
begin
  if v_value = '' then
    return;
  end if;

  -- Email la hinh dang duy nhat khong the nham lan.
  if position('@' in v_value) > 0 then
    if lower(v_value) ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
      return query select 'email'::text, lower(v_value);
    end if;
    return;
  end if;

  -- So dien thoai: CHI khi chuoi khong chua thu gi ma so dien thoai khong the
  -- chua. Day la cho ma ban cu sai: no vut bo chu cai roi coi phan con lai la
  -- so, bien ma Shopee thanh so gia.
  if v_value ~ '^[+0-9 ().-]+$' then
    v_phone := public.normalize_phone_vn(v_value);
    if v_phone ~ '^\+[1-9][0-9]{6,14}$' then
      return query select 'phone'::text, v_phone;
    end if;
  end if;

  -- Ma don: giu nguyen chu va so, bo qua hoa thuong va khoang trang.
  -- Shopee '251231EXAMPLE1' (14 ky tu), TikTok 18 chu so.
  v_code := upper(regexp_replace(v_value, '[[:space:]]', '', 'g'));
  if v_code ~ '^[A-Z0-9][A-Z0-9._-]{5,39}$' then
    return query select 'order_code'::text, v_code;
  end if;
end;
$$;

comment on function public.activation_contact_candidates(text) is
  'Phan loai mot chuoi kich hoat thanh email / phone / order_code, theo thu tu uu tien. Nguon su that duy nhat cho ca trigger, RPC, web va app.';

grant execute on function public.activation_contact_candidates(text) to authenticated, service_role;

-- 2) Cho phep kieu order_code -------------------------------------------------
alter table public.product_activation_contacts
  drop constraint if exists product_activation_contacts_contact_type_check;
alter table public.product_activation_contacts
  add constraint product_activation_contacts_contact_type_check
  check (contact_type = any (array['email'::text, 'phone'::text, 'order_code'::text]));

alter table public.user_access_contacts
  drop constraint if exists user_access_contacts_contact_type_check;
alter table public.user_access_contacts
  add constraint user_access_contacts_contact_type_check
  check (contact_type = any (array['email'::text, 'phone'::text, 'order_code'::text]));

-- San nao gui don nay sang, de tab Kich hoat hien "Shopee" / "TikTok".
alter table public.product_activation_contacts
  add column if not exists marketplace text;

comment on column public.product_activation_contacts.marketplace is
  'San TMDT gui don: shopee, tiktok... NULL voi don khong tu san.';

-- 3) Trigger chuan hoa --------------------------------------------------------
create or replace function public.normalize_product_activation_contact()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_value text := btrim(coalesce(new.contact_value, ''));
  v_forced boolean := (coalesce(new.contact_type, '') = 'order_code');
  v_type text;
  v_norm text;
begin
  if v_forced then
    -- Nguon don san da BIET day la ma don, nen khong doan lai theo hinh dang:
    -- mot ma Shopee toan so se bi nham thanh so dien thoai.
    v_norm := upper(regexp_replace(v_value, '[[:space:]]', '', 'g'));
    if v_norm !~ '^[A-Z0-9][A-Z0-9._-]{5,39}$' then
      raise exception using errcode = '22023', message = 'invalid_contact';
    end if;
    v_type := 'order_code';
  else
    select c.contact_type, c.normalized_value
    into v_type, v_norm
    from public.activation_contact_candidates(v_value) c
    limit 1;

    if v_norm is null then
      raise exception using errcode = '22023', message = 'invalid_contact';
    end if;
  end if;

  new.contact_type := v_type;
  new.normalized_value := v_norm;
  new.contact_value := v_value;

  if tg_op = 'UPDATE' and old.disabled and not new.disabled and new.approved_at is null then
    new.approved_at := now();
    new.approved_by := auth.uid();
  end if;

  return new;
end;
$$;

-- 4) RPC kich hoat chung (app + web) -----------------------------------------
create or replace function public.claim_user_access_contact(p_contact text)
returns table(contact_type text, contact_value text, programs_granted integer, access_roles text[])
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_value text := btrim(coalesce(p_contact, ''));
  v_type text;
  v_normalized text;
  v_existing public.user_access_contacts%rowtype;
  v_programs_granted integer;
  v_staff_id uuid;
  v_staff_owner uuid;
  v_roles text[] := array[]::text[];
  v_is_staff boolean := false;
  v_pac record;
  v_cand record;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'authentication_required';
  end if;

  -- Quyet dinh kieu lien he bang cach TRA TRONG DU LIEU THAT, khong doan theo
  -- hinh dang. Bat buoc phai the: mot ma don Shopee toan so vuot qua duoc bai
  -- kiem tra so dien thoai, nen doan theo hinh dang se nham.
  for v_cand in select * from public.activation_contact_candidates(v_value) loop
    if v_normalized is null then
      v_type := v_cand.contact_type;            -- du phong: ung vien dau tien
      v_normalized := v_cand.normalized_value;
    end if;

    if exists (
      select 1 from public.product_activation_contacts pac
      where pac.disabled = false
        and pac.normalized_value = v_cand.normalized_value
    ) or exists (
      select 1 from public.web_access_contacts staff
      where staff.disabled = false
        and (
          (v_cand.contact_type = 'email' and staff.email is not null
             and lower(btrim(staff.email)) = v_cand.normalized_value)
          or (v_cand.contact_type = 'phone' and staff.phone is not null
             and public.normalize_phone_vn(staff.phone) = v_cand.normalized_value)
        )
    ) then
      v_type := v_cand.contact_type;
      v_normalized := v_cand.normalized_value;
      exit;
    end if;
  end loop;

  if v_normalized is null then
    raise exception using errcode = '22023', message = 'invalid_contact';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(v_normalized, 1));

  -- Nhan su chi duoc nhan dien bang email/SDT; ma don khong bao gio la nhan su.
  select staff.id, staff.claimed_by_user_id, staff.roles
  into v_staff_id, v_staff_owner, v_roles
  from public.web_access_contacts staff
  where staff.disabled = false
    and (
      (v_type = 'email' and staff.email is not null and lower(btrim(staff.email)) = v_normalized)
      or (v_type = 'phone' and staff.phone is not null and public.normalize_phone_vn(staff.phone) = v_normalized)
    )
  limit 1
  for update;

  v_is_staff := found;
  if not v_is_staff then
    v_roles := array[]::text[];
  end if;

  if v_is_staff and v_staff_owner is not null and v_staff_owner <> v_user_id then
    raise exception using errcode = '23505', message = 'contact_already_claimed';
  end if;

  if v_is_staff and exists (
    select 1
    from public.web_access_contacts staff
    where staff.claimed_by_user_id = v_user_id
      and staff.id <> v_staff_id
  ) then
    raise exception using errcode = '23505', message = 'account_already_has_contact';
  end if;

  if not v_is_staff and not exists (
    select 1
    from public.product_activation_contacts pac
    where pac.disabled = false
      and pac.normalized_value = v_normalized
  ) then
    raise exception using errcode = 'P0001', message = 'order_contact_not_found';
  end if;

  select * into v_existing
  from public.user_access_contacts
  where normalized_value = v_normalized
  for update;

  if found and v_existing.user_id <> v_user_id then
    raise exception using errcode = '23505', message = 'contact_already_claimed';
  end if;

  select * into v_existing
  from public.user_access_contacts
  where user_id = v_user_id
  for update;

  if found and v_existing.normalized_value <> v_normalized then
    raise exception using errcode = '23505', message = 'account_already_has_contact';
  end if;

  if v_is_staff and v_staff_owner is null then
    update public.web_access_contacts
    set claimed_by_user_id = v_user_id
    where id = v_staff_id;
  end if;

  insert into public.user_access_contacts (
    user_id, contact_type, contact_value, normalized_value
  ) values (
    v_user_id, v_type, v_value, v_normalized
  )
  on conflict (user_id) do update
    set contact_value = excluded.contact_value,
        contact_type = excluded.contact_type,
        normalized_value = excluded.normalized_value,
        updated_at = now();

  -- Chi so dien thoai moi duoc ghi vao profiles. Ma don khong phai so lien lac.
  if v_type = 'phone' then
    update public.profiles
    set phone = v_normalized, updated_at = now()
    where id = v_user_id;
  end if;

  if v_is_staff then
    insert into public.user_programs (user_id, product_id, order_id)
    select v_user_id, p.id, null
    from public.products p
    on conflict (user_id, product_id) do nothing;

    insert into public.user_program_days (user_program_id, program_day_id, status)
    select up.id,
           pd.id,
           case when pd.day_number = 1 then 'current' else 'locked' end
    from public.user_programs up
    join public.program_days pd on pd.product_id = up.product_id
    where up.user_id = v_user_id
    on conflict (user_program_id, program_day_id) do nothing;
  else
    for v_pac in
      select pac.id, pac.product_id
      from public.product_activation_contacts pac
      where pac.disabled = false
        and pac.normalized_value = v_normalized
        and (pac.claimed_by_user_id is null or pac.claimed_by_user_id = v_user_id)
      for update
    loop
      update public.product_activation_contacts
      set claimed_by_user_id = v_user_id,
          claimed_at = coalesce(claimed_at, now())
      where id = v_pac.id;

      perform public.provision_product_for_user(v_user_id, v_pac.product_id);
    end loop;
  end if;

  select count(*)::integer into v_programs_granted
  from public.user_programs
  where user_id = v_user_id;

  return query select v_type, v_value, v_programs_granted, v_roles;
end;
$function$;

-- 5) RPC kich hoat mot san pham cu the ---------------------------------------
create or replace function public.activate_product_by_contact(p_product_id text, p_contact text)
returns table(product_id text, product_name text)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_value text := btrim(coalesce(p_contact, ''));
  v_type text;
  v_normalized text;
  v_row public.product_activation_contacts%rowtype;
  v_global_owner uuid;
  v_cand record;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'authentication_required';
  end if;

  -- Nhu claim_user_access_contact: tra trong du lieu that, khong doan hinh dang.
  for v_cand in select * from public.activation_contact_candidates(v_value) loop
    if v_normalized is null then
      v_type := v_cand.contact_type;
      v_normalized := v_cand.normalized_value;
    end if;
    if exists (
      select 1 from public.product_activation_contacts pac
      where pac.product_id = p_product_id
        and pac.normalized_value = v_cand.normalized_value
    ) then
      v_type := v_cand.contact_type;
      v_normalized := v_cand.normalized_value;
      exit;
    end if;
  end loop;

  if v_normalized is null then
    raise exception using errcode = '22023', message = 'invalid_contact';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(v_normalized, 1));

  select user_id into v_global_owner
  from public.user_access_contacts
  where normalized_value = v_normalized;
  if v_global_owner is not null and v_global_owner <> v_user_id then
    raise exception using errcode = '23505', message = 'contact_already_claimed';
  end if;

  select * into v_row
  from public.product_activation_contacts pac
  where pac.product_id = p_product_id
    and pac.normalized_value = v_normalized
    and pac.disabled = false
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'activation_contact_not_found';
  end if;

  if v_row.claimed_by_user_id is not null and v_row.claimed_by_user_id <> v_user_id then
    raise exception using errcode = '23505', message = 'contact_already_claimed';
  end if;

  update public.product_activation_contacts
  set claimed_by_user_id = v_user_id,
      claimed_at = coalesce(claimed_at, now())
  where id = v_row.id;

  if not exists (
    select 1 from public.user_access_contacts c where c.user_id = v_user_id
  ) then
    insert into public.user_access_contacts (user_id, contact_type, contact_value, normalized_value)
    values (v_user_id, v_type, v_value, v_normalized)
    on conflict do nothing;

    if v_type = 'phone' then
      update public.profiles
      set phone = v_normalized, updated_at = now()
      where id = v_user_id;
    end if;
  end if;

  perform public.provision_product_for_user(v_user_id, p_product_id);

  return query
  select p.id, p.name from public.products p where p.id = p_product_id;
end;
$function$;
