# TheraHOME — web app của khách

Bản web của app TheraHOME: đăng nhập bằng tài khoản app, 4 tab (Trang chủ, Lộ
trình, Cửa hàng, Cộng đồng), màn Ngày, Hồ sơ, Thông báo. Chạy trên Cloudflare
Workers + D1, gói miễn phí. **Trang không gọi Supabase lúc khách mở**: mọi thứ
đọc từ D1, việc khách làm được xếp hàng rồi đẩy về Supabase theo lịch.
(Trước 09/12/2026 đây là trang dự phòng chỉ-đọc `therahome-duphong`, không
đăng nhập.)

- Trang: https://therahome-app.therahome-crm.workers.dev
- Worker đồng bộ: `therahome-app-cron` — **ĐANG TẮT** (xem dưới)
- D1: `therahome-duphong` (vùng APAC; D1 không đổi tên được, khách không thấy)
- DNS therahomeai.com vẫn ở Tenten (chủ quyết 09/12/2026), nên chưa có tên miền riêng

## Đang tắt (từ 10/12/2026)

Web là dự phòng, chưa ai dùng, nên phần đồng bộ bị tắt cho khỏi tốn hạn mức
Supabase. Trang web vẫn chạy nhưng dữ liệu trong D1 đứng yên ở 10/12/2026;
việc khách làm trên web nằm trong hàng đợi D1, không về Supabase.

Đã tắt:
- 35 trigger `web_mirror` trên Supabase (ghi ~1.200 dòng/ngày vào
  `web_thay_doi`), và đã xoá sạch `web_thay_doi` (26 MB). Migration
  `TheraHOME-APP/supabase/migrations/202612102000_web_mirror_switched_off.sql`.
- Lịch của worker `therahome-app-cron` (`crons: []`), trước gọi `web_keo`
  96 lần/ngày.

Không xoá gì khác: các hàm `web_keo`/`web_ghi_ho`/`web_nap_lai`, D1, secret,
worker web đều còn. Trang web chỉ gọi Supabase khi có người đăng nhập lần
đầu trên web (hỏi mật khẩu GoTrue).

**Bật lại — đúng thứ tự:**
1. Bật trigger trên Supabase (SQL editor):
   ```sql
   do $$ declare r record; begin
     for r in select c.relnamespace::regnamespace sch, c.relname tbl
                from pg_trigger t join pg_class c on c.oid = t.tgrelid
               where t.tgname = 'web_mirror' and not t.tgisinternal loop
       execute format('alter table %s.%I enable trigger web_mirror', r.sch, r.tbl);
     end loop; end $$;
   ```
2. Xếp lại toàn bộ dữ liệu vào nhật ký (thay đổi lúc tắt không được ghi):
   gọi `web_nap_lai(p_bang)` cho từng bảng trong `web_cau_hinh_bang`
   (`npm run dong-bo:may -- --nap-lai` làm đúng việc đó, rồi kéo vào D1 local).
3. Trả `"crons": ["*/15 * * * *"]` vào `cron/wrangler.jsonc` rồi
   `npx wrangler deploy --config cron/wrangler.jsonc`. Lần chạy đầu kéo lại
   hết vào D1 thật (vài nghìn dòng D1 — xem "Giới hạn gói miễn phí").

## Đăng nhập — không dùng Supabase Auth

`src/lib/phien.ts`, `src/app/dang-nhap/`.

- **Email/mật khẩu:** lần đầu trên web hỏi GoTrue (`grant_type=password`) một
  lần; đúng thì lưu băm PBKDF2 100.000 vòng (`mat_khau_web`), lần sau so ở D1.
  bcrypt quá nặng cho 10 ms CPU, và workerd chặn PBKDF2 ở 100.000 vòng.
- **Google/Apple:** kiểm ID token bằng JWKS ngay trên worker
  (`src/lib/ma-dang-nhap-ngoai.ts`), khớp tài khoản theo email đã xác minh.
  Nút Google chỉ chạy khi địa chỉ web nằm trong Authorized JavaScript origins
  của OAuth client `880262966797-72authj1…`. Nút Apple cần một Services ID
  (`APPLE_WEB_SERVICES_ID`) — chưa có.
- Phiên: cookie HttpOnly `th_phien`, D1 chỉ giữ SHA-256 của nó, 90 ngày trượt.
  Sai 8 lần / 15 phút thì chặn.
- Tài khoản khoá/hết hạn bị đẩy ra; `account_type = 'review'` không bao giờ bị chặn.

## Dữ liệu và đồng bộ hai chiều

Phía Supabase: migration
`TheraHOME-APP/supabase/migrations/202612091300_web_app_mirror_and_write_on_behalf.sql`.

- `web_cau_hinh_bang` — 35 bảng được chép, cột chủ/nhóm/khoá, cột bị bỏ (ghi
  chú nội bộ, token cửa hàng…).
- Trigger `web_mirror` ghi mọi thay đổi vào `web_thay_doi` (giữ 3 ngày).
- `web_keo(p_tu)` — trả các dòng đổi sau mốc, mỗi khoá chỉ bản mới nhất.
- `web_ghi_ho(p_lenh)` — chạy lại việc khách làm **với tư cách chính khách**
  (đặt `request.jwt.claims`), nên mọi RPC/trigger/luật của app vẫn áp dụng.
- Chỉ `service_role` gọi được; anon/authenticated bị thu quyền.

Phía D1 (`db/schema-ban-sao.sql`, `db/schema-tai-khoan.sql`):

- `ban_sao(bang, khoa, chu, nhom, du_lieu)` — một bảng chung chứa JSON nguyên
  dòng của cả 35 bảng. Supabase thêm cột thì không phải sửa D1.
- `hang_doi_ghi` — việc khách làm trên web, chờ đẩy.
- `tai_khoan`, `mat_khau_web`, `phien`, `thu_sai`, `dong_bo_moc`.

Một vòng đồng bộ (`cron/dong-bo-hai-chieu.js`): **đẩy** hàng đợi qua
`web_ghi_ho` (rỗng thì không gọi), rồi **kéo** `web_keo` tối đa 3 trang × 500
dòng. Mốc ghi cùng mẻ với dữ liệu. Chi phí Supabase: ~96 lượt kéo/ngày, không
có gì đổi thì trả mảng rỗng.

Ghi từ web (`src/lib/ghi.ts`, `src/app/hanh-dong.ts`): sửa lạc quan `ban_sao`
+ thêm dòng hàng đợi trong cùng một batch. Lỗi tạm (rate limit, mạng) thì thử
lại tối đa 8 lần; lỗi hẳn thì bỏ dòng tạm, lần kéo sau đưa D1 về đúng.

Đọc (`src/lib/du-lieu.ts`): logic ngày/khoá giai đoạn/điểm đau dịch thẳng từ
app (`usePrograms`, `useAccessibleProgress`, `usePhasePurchase`…). Sửa bên app
thì sửa ở đây theo. "Hôm nay" theo múi giờ trình duyệt (cookie `tz`).

Thêm bảng: thêm dòng `web_cau_hinh_bang` + trigger `web_mirror` + `web_nap_lai`.
Thêm loại ghi: thêm nhánh `loai` trong `web_ghi_ho`.

## Khách mới: đăng ký, câu hỏi, quốc gia, kích hoạt (10/12/2026)

Để khách mới vẫn bắt đầu được khi Supabase sập, cả luồng chạy trên D1:

- **Đăng ký** (`src/app/dang-ky/`, `src/lib/tai-khoan-moi.ts`): web tự cấp
  uuid, ghi `tai_khoan` + `mat_khau_web` + một dòng profiles tạm, và
  `tai_khoan_cho` giữ mật khẩu mã hoá AES-GCM (secret `KHOA_MAT_KHAU_CHO`).
  Google mà chưa có tài khoản cũng đi đường này (không mật khẩu).
  Không gửi mã email (email_confirm true); chủ thật của địa chỉ lấy lại được
  bằng "Quên mật khẩu" trong app.
- **Cron** (`taoTaiKhoan` trong `cron/dong-bo-hai-chieu.js`) tạo tài khoản
  bằng GoTrue admin API với ĐÚNG uuid đó, rồi xoá mật khẩu mã hoá. Lệnh ghi
  của khách chờ đến khi tài khoản có trên Supabase mới được đẩy. Email đã có
  trên Supabase → `trang_thai = 2`, tài khoản chỉ sống trên web — CSKH xử lý
  tay (`SELECT * FROM tai_khoan_cho WHERE trang_thai = 2`).
- **Câu hỏi + quốc gia** (`src/app/bat-dau/`): giống app; `(app)/layout.tsx`
  chặn khách chưa xong (trừ review). Ghi qua lệnh `ho_so`.
- **Kích hoạt** (`kichHoat` trong `src/app/hanh-dong.ts`): danh sách đơn chỉ
  có trên Supabase, nên web mở lộ trình NGAY bằng một dòng `user_programs`
  tạm và xếp lệnh `kich_hoat`. Supabase đúng thì `web_ghi_ho` chuyển các lệnh
  ngày tập/điểm đau sang chương trình thật theo `product_id`; sai thì dòng
  tạm bị gỡ và màn kích hoạt báo "chưa tìm thấy đơn hàng".
  Migration: `202612101900_…`, `202612101930_web_provisional_activation`.

## Chưa có trên web (app vẫn làm)

Chat TheraAI/đội hỗ trợ, gửi đơn cửa hàng (`place-app-order`),
khảo sát giai đoạn, đặt lịch/gọi chuyên viên, tải ảnh/video lên (đăng bài chỉ
chữ, không đổi ảnh đại diện), mời bạn bè, đặt lại mật khẩu, xoá tài khoản,
nhắc giờ, HealthKit, camera tập, IAP.

## Chạy ở máy

```
npm install
npm run db:tao-local         # tạo bảng D1 local
npm run dong-bo:may -- --nap-lai   # nạp lần đầu (~24k dòng, ~1 phút)
npm run dev                  # hoặc preview "therahome-app-web" cổng 3100
```

`.env.local` (gitignored): `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`. `npm run dong-bo:may` chạy đúng mã của cron vào
D1 local. Đừng để lệnh thử nằm trong `hang_doi_ghi` local rồi chạy đồng bộ —
nó đẩy thật lên Supabase production.

## Deploy (chỉ khi chủ bảo)

```
npm run cf:deploy                                  # web app
npx wrangler deploy --config cron/wrangler.jsonc   # worker đồng bộ
```

Secret: `SUPABASE_ANON_KEY` trên `therahome-app`, `SUPABASE_SERVICE_ROLE_KEY`
trên `therahome-app-cron`. Sửa `wrangler.jsonc` thì chạy `npm run cf:typegen`.

## Giới hạn gói miễn phí

- Gói miễn phí ghi 10 ms CPU mỗi lượt; trang Next vẽ ở máy chủ không xuống
  được mức đó (trang đăng nhập không đọc dữ liệu vẫn ~20 ms). Đo 10/12/2026
  bằng `wrangler tail --format json` (trường `cpuTime`): lượt đầu trên isolate
  mới 150–400 ms, các lượt sau 20–60 ms. `worker.ts` import tĩnh server Next
  và `routePreloadingBehavior: "onStart"` đẩy việc nạp code sang lúc khởi động
  isolate (~115 ms, giới hạn 1 s, đo bằng `wrangler check startup`): tổng CPU
  cùng một loạt 36 lượt mở giảm 2.738 → 2.028 ms. Phần còn lại là React vẽ
  trang lần đầu trên isolate mới, không nạp trước được. Tới 10/12 chưa có
  lượt nào bị chặn. Chủ chọn giữ miễn phí và theo dõi:
  Workers & Pages → therahome-app → Metrics → Errors. Thấy lỗi 1102 thì tính
  tiếp (giảm việc vẽ ở máy chủ hoặc gói 5 USD/tháng).
- D1: 5 triệu dòng đọc, 100.000 dòng ghi mỗi ngày (theo giờ UTC). Mỗi dòng
  `ban_sao` tốn 3 lượt ghi (bảng + 2 chỉ mục). Lần nạp đầu vào D1 trống tốn
  78.594 (09/12/2026, Cloudflare gửi thư cảnh báo 80%). Từ 10/12 mọi lệnh ghi
  `ban_sao`/`tai_khoan` có `WHERE … IS NOT excluded…`: dòng không đổi thì không
  ghi, kéo về không có gì thì không đụng D1. Nạp lại vào D1 đã đầy đủ giờ chỉ
  tốn số dòng thật sự khác. Đồng bộ thường ngày ~2.400 dòng ghi.
  Số theo giờ: GraphQL `d1AnalyticsAdaptiveGroups`.
- Bundle 1,34 MB gzip / giới hạn 3 MB.

## Những chỗ dễ vấp

- D1 không nhận `BEGIN`/`COMMIT`; trong worker dùng `env.DB.batch()`.
- Cron phải là worker riêng: `@opennextjs/cloudflare` tự sinh
  `.open-next/worker.js`, không chừa chỗ cho `scheduled`.
- Mux: dùng hls.js trước, HLS gốc sau — Chrome mới trả "maybe" cho HLS gốc
  nhưng có bản không phát nổi.
- Số thực tính bằng `Math.cos/sin` phải làm tròn trước khi render, nếu không
  máy chủ và trình duyệt lệch chữ số cuối → lỗi hydrate.
