-- Bản sao dữ liệu Supabase trên D1, và hàng đợi ghi ngược. (09/12/2026)
--
-- Một bảng chung cho mọi bảng được chép (35 bảng, cấu hình ở
-- public.web_cau_hinh_bang bên Supabase): mỗi dòng giữ nguyên JSON của dòng
-- gốc. Lý do không làm 35 bảng có cột: Supabase thêm cột thì web không phải
-- sửa schema D1, và đồng bộ chỉ là "ghi đè JSON theo khoá".
--
--   chu  = id người sở hữu dòng (lọc "của tôi")
--   nhom = khoá phụ hay tra (chương trình, bài viết, sản phẩm…)
--
-- Không bao giờ DROP: chạy lại an toàn.

CREATE TABLE IF NOT EXISTS ban_sao (
  bang    TEXT NOT NULL,
  khoa    TEXT NOT NULL,
  chu     TEXT,
  nhom    TEXT,
  du_lieu TEXT NOT NULL,
  PRIMARY KEY (bang, khoa)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ban_sao_chu ON ban_sao (bang, chu);
CREATE INDEX IF NOT EXISTS ban_sao_nhom ON ban_sao (bang, nhom);

-- Mốc đồng bộ: id cuối cùng đã kéo từ public.web_thay_doi.
CREATE TABLE IF NOT EXISTS dong_bo_moc (
  ten     TEXT PRIMARY KEY,
  gia_tri TEXT NOT NULL,
  luc     TEXT
);

-- Việc khách làm trên web, chờ đẩy về Supabase qua public.web_ghi_ho.
--   trang_thai: 0 chờ, 1 xong, 2 hỏng hẳn (đã hoàn lại trên D1)
--   khoa_tam:   "bang|khoa" của dòng tạm đã ghi lạc quan vào ban_sao, xoá
--               khi Supabase trả kết quả thật (dòng thật về ở lần kéo sau).
CREATE TABLE IF NOT EXISTS hang_doi_ghi (
  ma          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL,
  loai        TEXT NOT NULL,
  du_lieu     TEXT NOT NULL,
  khoa_tam    TEXT,
  tao_luc     INTEGER NOT NULL,
  so_lan_thu  INTEGER NOT NULL DEFAULT 0,
  trang_thai  INTEGER NOT NULL DEFAULT 0,
  loi         TEXT
);
CREATE INDEX IF NOT EXISTS hang_doi_cho ON hang_doi_ghi (trang_thai, ma);
