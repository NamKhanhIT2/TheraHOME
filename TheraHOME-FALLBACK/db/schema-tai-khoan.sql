-- Tài khoản và phiên đăng nhập của web. (09/12/2026)
--
-- Dữ liệu sống (phiên, mật khẩu web) — không bao giờ DROP.
-- Chạy lại nhiều lần vẫn an toàn nhờ IF NOT EXISTS.

-- Rút từ bản sao `profiles` mỗi lần đồng bộ kéo về (cron/dong-bo-hai-chieu.js).
CREATE TABLE IF NOT EXISTS tai_khoan (
  id                   TEXT PRIMARY KEY,        -- auth.users.id
  email                TEXT,
  email_thuong         TEXT,                    -- lower(email), để tra cứu
  ten_dang_nhap_thuong TEXT,                    -- lower(profiles.username)
  ten                  TEXT,                    -- tên hiển thị
  loai                 TEXT,                    -- profiles.account_type ('review' bỏ qua mọi giới hạn)
  google_sub           TEXT,                    -- để dành; hiện khớp Google/Apple theo email đã xác minh
  apple_sub            TEXT,
  bi_khoa              INTEGER NOT NULL DEFAULT 0, -- profiles.locked hoặc deleted_at
  het_han              TEXT,                    -- profiles.expires_at
  cap_nhat_luc         TEXT
);
CREATE INDEX IF NOT EXISTS idx_tk_email ON tai_khoan(email_thuong);
CREATE INDEX IF NOT EXISTS idx_tk_ten ON tai_khoan(ten_dang_nhap_thuong);
CREATE INDEX IF NOT EXISTS idx_tk_google ON tai_khoan(google_sub);
CREATE INDEX IF NOT EXISTS idx_tk_apple ON tai_khoan(apple_sub);

-- Băm PBKDF2 riêng của web, chỉ có sau lần đầu người đó đăng nhập web bằng
-- mật khẩu (xem src/app/dang-nhap/hanh-dong.ts). KHÔNG chép bcrypt từ Supabase.
CREATE TABLE IF NOT EXISTS mat_khau_web (
  user_id      TEXT PRIMARY KEY,
  bam          TEXT NOT NULL,
  cap_nhat_luc TEXT NOT NULL
);

-- Cookie mang chuỗi ngẫu nhiên, ở đây chỉ có SHA-256 của nó.
CREATE TABLE IF NOT EXISTS phien (
  ma_bam   TEXT PRIMARY KEY,
  user_id  TEXT NOT NULL,
  tao_luc  TEXT NOT NULL,
  het_han  INTEGER NOT NULL,                   -- ms epoch
  thiet_bi TEXT
);
CREATE INDEX IF NOT EXISTS idx_phien_user ON phien(user_id);

-- Đếm lần nhập sai mật khẩu, khoá theo SHA-256 của email/tên đăng nhập.
CREATE TABLE IF NOT EXISTS thu_sai (
  khoa   TEXT PRIMARY KEY,
  so_lan INTEGER NOT NULL,
  tu_luc INTEGER NOT NULL
);
