-- Web app: provisional activation (2026-12-10).
--
-- When a customer activates a product on the web, the web shows the roadmap
-- at once under a provisional user_programs id and queues kich_hoat. The
-- commands that follow (diem_dau / xong_ngay / xem_video) now carry
-- product_id, and web_ghi_ho re-points them to the real program that
-- activate_product_by_contact created. If the activation was refused, the
-- program does not exist and those commands fail (the web drops its
-- provisional rows). Body otherwise identical to 202612101900.

create or replace function public.web_ghi_ho(p_lenh jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  l    jsonb;
  d    jsonb;
  uid  uuid;
  ra   jsonb := '[]'::jsonb;
  moi  uuid;
  p    public.profiles%rowtype;
begin
  for l in select * from jsonb_array_elements(coalesce(p_lenh, '[]'::jsonb)) loop
    begin
      uid := (l ->> 'user_id')::uuid;
      d   := coalesce(l -> 'du_lieu', '{}'::jsonb);
      moi := null;

      select * into p from public.profiles where id = uid;
      if not found or p.deleted_at is not null then raise exception 'account_gone'; end if;
      if coalesce(p.account_type, '') <> 'review'
         and (coalesce(p.locked, false) or (p.expires_at is not null and p.expires_at < now())) then
        raise exception 'account_locked';
      end if;

      perform set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', uid::text, true);
      perform set_config('request.jwt.claim.role', 'authenticated', true);

      -- A customer who activated on the web while Supabase was down trained
      -- on a provisional user_programs id. Once kich_hoat (earlier in the same
      -- queue) has created the real program, point their day/pain/video
      -- commands at it by product.
      if d ? 'product_id' and d ? 'user_program_id'
         and not exists (select 1 from public.user_programs
                          where id::text = d ->> 'user_program_id' and user_id = uid) then
        d := jsonb_set(d, '{user_program_id}',
               coalesce(to_jsonb((select id from public.user_programs
                                   where user_id = uid and product_id = d ->> 'product_id'
                                   order by activated_at desc limit 1)), 'null'::jsonb));
      end if;

      case l ->> 'loai'
        when 'nuoc' then
          insert into public.water_logs (user_id, log_date, cups_logged)
          values (uid, (d ->> 'ngay')::date, greatest(0, least(8, (d ->> 'coc')::int)))
          on conflict (user_id, log_date) do update set cups_logged = excluded.cups_logged;

        when 'diem_dau' then
          if not exists (select 1 from public.user_programs where id = (d ->> 'user_program_id')::uuid and user_id = uid) then
            raise exception 'not_authorized';
          end if;
          -- pain_logs has no unique key; the app de-duplicates by looking
          -- first, so do the same here.
          if not exists (select 1 from public.pain_logs
                          where user_program_id = (d ->> 'user_program_id')::uuid
                            and program_day_id = (d ->> 'program_day_id')::uuid) then
            insert into public.pain_logs (id, user_id, user_program_id, program_day_id, score)
            values (coalesce((d ->> 'id')::uuid, gen_random_uuid()), uid, (d ->> 'user_program_id')::uuid,
                    (d ->> 'program_day_id')::uuid, greatest(0, least(10, (d ->> 'diem')::int)));
          end if;

        when 'xong_ngay' then
          perform public.mark_day_watched((d ->> 'user_program_id')::uuid, (d ->> 'program_day_id')::uuid);

        when 'xem_video' then
          perform public.record_day_video_watch(
            (d ->> 'user_program_id')::uuid, (d ->> 'program_day_id')::uuid, d ->> 'playback_id',
            (d ->> 'thoi_luong')::int, (d ->> 'vi_tri')::int,
            array(select jsonb_array_elements_text(coalesce(d -> 'buckets', '[]'::jsonb))::int),
            coalesce((d ->> 'phien_moi')::boolean, false));

        when 'ho_so' then
          -- Only what the app's own profile screens may change. Privileged
          -- columns are not reachable from here at all.
          update public.profiles set
            full_name            = case when d ? 'full_name' then nullif(btrim(d ->> 'full_name'), '') else full_name end,
            phone                = case when d ? 'phone' then nullif(btrim(d ->> 'phone'), '') else phone end,
            treatment_area       = case when d ? 'treatment_area' then d ->> 'treatment_area' else treatment_area end,
            goal                 = case when d ? 'goal' then d ->> 'goal' else goal end,
            language             = case when d ? 'language' then d ->> 'language' else language end,
            language_explicit    = case when d ? 'language' then true else language_explicit end,
            data_sharing_enabled = case when d ? 'data_sharing_enabled' then (d ->> 'data_sharing_enabled')::boolean else data_sharing_enabled end,
            notify_comments      = case when d ? 'notify_comments' then (d ->> 'notify_comments')::boolean else notify_comments end,
            notify_replies       = case when d ? 'notify_replies' then (d ->> 'notify_replies')::boolean else notify_replies end,
            notify_reactions     = case when d ? 'notify_reactions' then (d ->> 'notify_reactions')::boolean else notify_reactions end,
            notify_community     = case when d ? 'notify_community' then (d ->> 'notify_community')::boolean else notify_community end,
            -- Onboarding + country, as app/(onboarding)/consent.tsx and country.tsx
            -- write them. Only ever flipped to true; the country lock trigger
            -- still refuses a second change once country_confirmed is set.
            onboarding_completed = case when coalesce((d ->> 'onboarding_completed')::boolean, false) then true else onboarding_completed end,
            country              = case when d ? 'country' then d ->> 'country' else country end,
            country_confirmed    = case when coalesce((d ->> 'country_confirmed')::boolean, false) then true else country_confirmed end,
            updated_at           = now()
          where id = uid;

        when 'cam_xuc_bai' then
          if nullif(d ->> 'cam_xuc', '') is null then
            delete from public.post_likes where post_id = (d ->> 'post_id')::uuid and user_id = uid;
          else
            insert into public.post_likes (post_id, user_id, reaction)
            values ((d ->> 'post_id')::uuid, uid, d ->> 'cam_xuc')
            on conflict (post_id, user_id) do update set reaction = excluded.reaction;
          end if;

        when 'cam_xuc_binh_luan' then
          if nullif(d ->> 'cam_xuc', '') is null then
            delete from public.comment_likes where comment_id = (d ->> 'comment_id')::uuid and user_id = uid;
          else
            insert into public.comment_likes (comment_id, user_id, reaction)
            values ((d ->> 'comment_id')::uuid, uid, d ->> 'cam_xuc')
            on conflict (comment_id, user_id) do update set reaction = excluded.reaction;
          end if;

        when 'luu_bai' then
          if coalesce((d ->> 'luu')::boolean, true) then
            insert into public.post_saves (post_id, user_id) values ((d ->> 'post_id')::uuid, uid)
            on conflict (post_id, user_id) do nothing;
          else
            delete from public.post_saves where post_id = (d ->> 'post_id')::uuid and user_id = uid;
          end if;

        when 'binh_luan' then
          moi := public.create_community_comment((d ->> 'post_id')::uuid, d ->> 'noi_dung',
                                                 nullif(d ->> 'parent_id', '')::uuid, null);

        when 'sua_binh_luan' then
          update public.post_comments set text = d ->> 'noi_dung'
           where id = (d ->> 'comment_id')::uuid and author_id = uid;

        when 'xoa_binh_luan' then
          delete from public.post_comments where id = (d ->> 'comment_id')::uuid and author_id = uid;

        when 'dang_bai' then
          -- BEFORE INSERT triggers fill the author snapshot and set the
          -- moderation status (pending for customers), exactly as in the app.
          insert into public.community_posts (id, author_id, text, tag, post_type, day_milestone, phase_milestone, progress_snapshot)
          values (coalesce((d ->> 'id')::uuid, gen_random_uuid()), uid, d ->> 'noi_dung', 'story',
                  coalesce(d ->> 'loai_bai', 'text'), nullif(d ->> 'day_milestone', '')::int,
                  nullif(d ->> 'phase_milestone', ''), d -> 'progress_snapshot')
          returning id into moi;

        when 'sua_bai' then
          update public.community_posts set text = d ->> 'noi_dung'
           where id = (d ->> 'post_id')::uuid and author_id = uid;

        when 'xoa_bai' then
          delete from public.community_posts where id = (d ->> 'post_id')::uuid and author_id = uid;

        when 'an_bai' then
          insert into public.hidden_community_posts (user_id, post_id) values (uid, (d ->> 'post_id')::uuid)
          on conflict do nothing;

        when 'an_binh_luan' then
          insert into public.hidden_community_comments (user_id, comment_id) values (uid, (d ->> 'comment_id')::uuid)
          on conflict do nothing;

        when 'chan' then
          insert into public.blocked_community_users (blocker_id, blocked_id) values (uid, (d ->> 'blocked_id')::uuid)
          on conflict do nothing;

        when 'bao_cao' then
          insert into public.content_reports (content_type, content_id, reason, reporter_id)
          values (d ->> 'loai_noi_dung', (d ->> 'content_id')::uuid, d ->> 'ly_do', uid)
          on conflict do nothing;

        when 'doc_thong_bao' then
          update public.notifications set read = true
           where user_id = uid and read = false
             and (coalesce((d ->> 'tat_ca')::boolean, false)
                  or id in (select (x)::uuid from jsonb_array_elements_text(coalesce(d -> 'ids', '[]'::jsonb)) x));

        when 'check_in' then
          perform public.submit_daily_check_in(d ->> 'tam_trang', coalesce((d ->> 'chia_se')::boolean, false));

        when 'tham_gia_thu_thach' then
          insert into public.challenge_participants (challenge_id, user_id) values ((d ->> 'challenge_id')::uuid, uid)
          on conflict (challenge_id, user_id) do nothing;

        when 'kich_hoat' then
          -- Same RPC as the app's Roadmap activation card; it checks the
          -- contact against product_activation_contacts (never mirrored).
          perform public.activate_product_by_contact(d ->> 'product_id', d ->> 'lien_he');

        else
          raise exception 'unsupported_command %', l ->> 'loai';
      end case;

      ra := ra || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('ma', l -> 'ma', 'ok', true, 'id', moi)));
    exception when others then
      ra := ra || jsonb_build_array(jsonb_build_object('ma', l -> 'ma', 'ok', false, 'loi', sqlerrm));
    end;
  end loop;
  return ra;
end $$;

revoke all on function public.web_ghi_ho(jsonb) from public, anon, authenticated;
grant execute on function public.web_ghi_ho(jsonb) to service_role;
