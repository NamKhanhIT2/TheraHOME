-- Web app dự phòng (TheraHOME-FALLBACK) TẮT, 2026-12-10.
--
-- Web chỉ là dự phòng, chưa ai dùng. Phần tốn hạn mức Supabase:
--   * 35 trigger `web_mirror` (hàm web_ghi_thay_doi) ghi một dòng vào
--     web_thay_doi cho MỖI lần app ghi vào 35 bảng (~1.200 dòng/ngày; bảng
--     26 MB / 110 MB của cả DB). Tắt trigger, xoá sạch nhật ký.
--   * Worker cron therahome-app-cron gọi web_keo 96 lần/ngày — tắt lịch ở
--     TheraHOME-FALLBACK/cron/wrangler.jsonc (crons: []).
-- Không xoá hàm, bảng, hay quyền nào: web_keo / web_ghi_ho / web_nap_lai
-- vẫn còn nguyên.
--
-- BẬT LẠI (thứ tự quan trọng):
--   1. Bật trigger: chạy khối DO bên dưới với `enable` thay cho `disable`.
--   2. Nạp lại toàn bộ, vì thay đổi lúc tắt không được ghi:
--        cd TheraHOME-FALLBACK && npm run dong-bo:may -- --nap-lai
--      (chạy vào D1 LOCAL; với D1 thật thì để cron kéo sau bước 3 —
--      web_nap_lai đã xếp mọi dòng vào web_thay_doi nên cron kéo đủ.)
--   3. Trả lịch "*/15 * * * *" vào cron/wrangler.jsonc rồi
--        npx wrangler deploy --config cron/wrangler.jsonc
-- Xem README của TheraHOME-FALLBACK, mục "Đang tắt".

do $$
declare r record;
begin
  for r in
    select c.relnamespace::regnamespace as sch, c.relname as tbl
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_proc p on p.oid = t.tgfoid
     where p.proname = 'web_ghi_thay_doi' and t.tgname = 'web_mirror' and not t.tgisinternal
  loop
    execute format('alter table %s.%I disable trigger web_mirror', r.sch, r.tbl);
  end loop;
end $$;

truncate table public.web_thay_doi;
