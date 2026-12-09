import "server-only";
import { db } from "@/lib/d1";
import { docBang, docMot, docTheoChu, docTheoNhom, layChuongTrinh, ngayDiaPhuong } from "@/lib/du-lieu";

/* Phần đọc riêng của tab Cộng đồng, thứ du-lieu.ts chung chưa có.
 *
 * App lấy mấy thứ này qua RPC SECURITY DEFINER (get_community_highlights,
 * get_my_check_in_today, get_community_profile) vì RLS của profiles chỉ cho
 * đọc hàng của chính mình. Web đọc bản sao trên D1 nên tự tính, và chỉ đưa
 * ra đúng những gì các RPC đó đưa: tên, ảnh, chuỗi ngày, số buổi.
 * Mọi phép lọc/đếm nặng để SQLite làm (json_extract), không parse cả bảng
 * trong Worker — gói miễn phí chỉ có 10 ms CPU. (09/12/2026) */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dong = Record<string, any>;

async function truyVan(sql: string, ...tham: unknown[]) {
  const r = await (await db()).prepare(sql).bind(...tham).all<Record<string, unknown>>();
  return r.results ?? [];
}

function cho(n: number) {
  return Array.from({ length: n }, () => "?").join(",");
}

/** D1 nhận tối đa 100 tham số mỗi câu: chia danh sách id thành từng mẻ 90. */
async function theoMe(ids: string[], lam: (me: string[]) => Promise<Record<string, unknown>[]>) {
  const ra: Record<string, unknown>[] = [];
  for (let i = 0; i < ids.length; i += 90) ra.push(...(await lam(ids.slice(i, i + 90))));
  return ra;
}

/** Ngày "hôm nay" của điểm danh: máy chủ tính theo giờ Việt Nam
 * (submit_daily_check_in), không theo giờ máy khách. */
export function ngayDiemDanh() {
  return ngayDiaPhuong("Asia/Ho_Chi_Minh");
}

/* ---------- điểm danh ----------------------------------------------------- */

export async function diemDanhHomNay(uid: string) {
  const hom = ngayDiemDanh();
  const ds = await docTheoChu("daily_check_ins", uid);
  return ds.find((c) => c.check_in_date === hom) ?? null;
}

/** = day_number của get_my_check_in_today: ngày xa nhất đã xong trong lộ trình. */
export async function ngayXongXaNhat(uid: string): Promise<number | null> {
  const cts = await layChuongTrinh(uid);
  if (!cts.length) return null;
  const ids = cts.map((c) => c.id);
  const sp = [...new Set(cts.map((c) => c.sanPham.id))];
  const [xong, ngay] = await Promise.all([
    truyVan(
      `SELECT json_extract(du_lieu,'$.program_day_id') AS d FROM ban_sao WHERE bang='user_program_days' AND nhom IN (${cho(ids.length)}) AND json_extract(du_lieu,'$.status')='done'`,
      ...ids,
    ),
    truyVan(
      `SELECT khoa, json_extract(du_lieu,'$.day_number') AS n FROM ban_sao WHERE bang='program_days' AND nhom IN (${cho(sp.length)})`,
      ...sp,
    ),
  ]);
  const so = new Map(ngay.map((r) => [String(r.khoa), Number(r.n)]));
  const max = Math.max(0, ...xong.map((r) => so.get(String(r.d)) ?? 0));
  return max > 0 ? max : null;
}

/* ---------- dải thành viên chăm chỉ (get_community_highlights) ------------ */

export type ThanhVien = {
  id: string;
  ten: string;
  anh: string | null;
  chuoi: number;
  soBuoi: number;
  diemDanh: boolean;
};

/** Thành viên tập nhiều nhất và CÓ ẢNH (như RPC), bỏ admin/cskh/tester.
 * Một câu SQL: D1 nhận tối đa 100 tham số nên không đưa danh sách vài trăm
 * id vào IN (...) được. `INDEXED BY` vì không có ANALYZE, SQLite chọn quét
 * khoá chính theo `bang` (17k dòng user_program_days, ~2,7 s) thay vì tra
 * chỉ mục nhom/chu (~25 ms). D1 tính tiền theo số dòng đọc nên phải ép. */
export async function layNoiBat(uid: string, daChan: Set<string>, gioiHan = 20): Promise<ThanhVien[]> {
  const rows = await truyVan(
    `WITH ct AS MATERIALIZED (
       SELECT p.khoa AS uid, u.khoa AS ct, coalesce(json_extract(u.du_lieu,'$.streak'),0) AS chuoi
         FROM ban_sao p CROSS JOIN ban_sao u INDEXED BY ban_sao_chu
        WHERE p.bang='profiles' AND p.khoa <> ?
          AND coalesce(json_extract(p.du_lieu,'$.avatar_url'),'') <> ''
          AND coalesce(trim(json_extract(p.du_lieu,'$.full_name')),'') <> ''
          AND coalesce(json_extract(p.du_lieu,'$.account_type'),'') NOT IN ('admin','cskh','tester')
          AND json_extract(p.du_lieu,'$.deleted_at') IS NULL
          AND u.bang='user_programs' AND u.chu=p.khoa),
     x AS (
       SELECT ct.uid, COUNT(*) AS so_buoi, MAX(ct.chuoi) AS chuoi
         FROM ct CROSS JOIN ban_sao d INDEXED BY ban_sao_nhom
        WHERE d.bang='user_program_days' AND d.nhom=ct.ct AND json_extract(d.du_lieu,'$.status')='done'
        GROUP BY ct.uid ORDER BY so_buoi DESC, chuoi DESC LIMIT ?)
     SELECT x.uid AS id, trim(json_extract(p.du_lieu,'$.full_name')) AS ten, json_extract(p.du_lieu,'$.avatar_url') AS anh,
            x.chuoi, x.so_buoi,
            EXISTS(SELECT 1 FROM ban_sao c INDEXED BY ban_sao_chu WHERE c.bang='daily_check_ins' AND c.chu=x.uid
                     AND json_extract(c.du_lieu,'$.check_in_date') = ?) AS diem_danh
       FROM x JOIN ban_sao p ON p.bang='profiles' AND p.khoa=x.uid
      ORDER BY x.so_buoi DESC, x.chuoi DESC`,
    uid,
    gioiHan + daChan.size,
    ngayDiemDanh(),
  );
  return rows
    .filter((r) => !daChan.has(String(r.id)))
    .slice(0, gioiHan)
    .map((r) => ({ id: String(r.id), ten: String(r.ten), anh: String(r.anh), chuoi: Number(r.chuoi) || 0, soBuoi: Number(r.so_buoi) || 0, diemDanh: !!Number(r.diem_danh) }));
}

/* ---------- thử thách (useChallenges) ------------------------------------ */

export type ThuThach = {
  id: string;
  ten: string;
  moTa: string | null;
  icon: string;
  mucTieu: number;
  soNguoi: number;
  daThamGia: boolean;
  daXong: boolean;
  duDieuKien: boolean;
};

export async function layThuThach(uid: string): Promise<ThuThach | null> {
  const c = (await docBang("challenges"))
    .filter((x) => x.active === true)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  if (!c) return null;
  const [tg, cts] = await Promise.all([docTheoNhom("challenge_participants", c.id), layChuongTrinh(uid)]);
  const cuaToi = tg.find((p) => p.user_id === uid);
  return {
    id: c.id,
    ten: c.title,
    moTa: c.description ?? null,
    icon: c.icon ?? "🔥",
    mucTieu: Number(c.target_streak_days) || 7,
    soNguoi: tg.length,
    daThamGia: !!cuaToi,
    daXong: !!cuaToi?.completed_at,
    duDieuKien: cts.some((p) => p.chuoi >= (Number(c.target_streak_days) || 7)),
  };
}

/* ---------- cảm xúc bình luận -------------------------------------------- */

export async function demCamXucBinhLuan(ids: string[]) {
  const ra = new Map<string, Record<string, number>>();
  if (!ids.length) return ra;
  const rows = await theoMe(ids, (me) =>
    truyVan(
      `SELECT nhom, json_extract(du_lieu,'$.reaction') AS r, COUNT(*) AS n FROM ban_sao WHERE bang='comment_likes' AND nhom IN (${cho(me.length)}) GROUP BY nhom, r`,
      ...me,
    ),
  );
  for (const x of rows) {
    const m = ra.get(String(x.nhom)) ?? {};
    m[String(x.r)] = Number(x.n);
    ra.set(String(x.nhom), m);
  }
  return ra;
}

/* ---------- hồ sơ cộng đồng (get_community_profile) ---------------------- */

export async function layHoSoCongDong(id: string) {
  const p = await docMot("profiles", id);
  if (!p || p.deleted_at) return null;
  const [cts, bai] = await Promise.all([
    truyVan(
      `SELECT khoa, json_extract(du_lieu,'$.streak') AS chuoi, json_extract(du_lieu,'$.adherence_pct') AS tt FROM ban_sao WHERE bang='user_programs' AND chu = ?`,
      id,
    ),
    docTheoChu("community_posts", id),
  ]);
  return {
    id,
    ten: String(p.full_name ?? "").trim() || "Ẩn danh",
    anh: (p.avatar_url as string | null) ?? null,
    chuoi: Math.max(0, ...cts.map((c) => Number(c.chuoi) || 0)),
    loTrinhXong: cts.filter((c) => (Number(c.tt) || 0) >= 100).length,
    soBai: bai.filter((b: Dong) => b.status === "approved" && !b.hidden).length,
    bai,
  };
}

/** Bài chính thức (TheraHOME) cho trang hồ sơ "official". */
export async function layBaiChinhThuc() {
  const rows = await truyVan(`SELECT du_lieu FROM ban_sao WHERE bang='community_posts' AND json_extract(du_lieu,'$.is_official') = 1`);
  return rows.map((r) => JSON.parse(String(r.du_lieu)) as Dong);
}

/** Các bài theo danh sách id (bài đã lưu). */
export async function layBaiTheoId(ids: string[]) {
  if (!ids.length) return [];
  const rows = await theoMe(ids, (me) => truyVan(`SELECT du_lieu FROM ban_sao WHERE bang='community_posts' AND khoa IN (${cho(me.length)})`, ...me));
  return rows.map((r) => JSON.parse(String(r.du_lieu)) as Dong);
}
