import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { db } from "./d1";

/* Lớp đọc dữ liệu của web: mọi thứ lấy từ bảng `ban_sao` trên D1 (bản chép
 * Supabase, xem cron/dong-bo-hai-chieu.js). Không có lệnh nào ở đây gọi
 * Supabase.
 *
 * Logic tính ngày/trạng thái/khoá giai đoạn dịch thẳng từ app:
 *   src/hooks/usePrograms.ts, useAccessibleProgress.ts, usePhasePurchase.ts,
 *   useRequestDay.ts, app/(tabs)/roadmap.tsx, app/day/[dayId].tsx
 * Sửa bên app thì sửa ở đây theo. (09/12/2026)
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dong = Record<string, any>;

/* ---------- đọc thô --------------------------------------------------- */

async function docNhieu(sql: string, ...tham: unknown[]): Promise<Dong[]> {
  const r = await (await db()).prepare(sql).bind(...tham).all<{ du_lieu: string }>();
  return (r.results ?? []).map((x) => JSON.parse(x.du_lieu));
}

export function docBang(bang: string) {
  return docNhieu("SELECT du_lieu FROM ban_sao WHERE bang = ?", bang);
}
export function docTheoChu(bang: string, chu: string) {
  return docNhieu("SELECT du_lieu FROM ban_sao WHERE bang = ? AND chu = ?", bang, chu);
}
export function docTheoNhom(bang: string, nhom: string) {
  return docNhieu("SELECT du_lieu FROM ban_sao WHERE bang = ? AND nhom = ?", bang, nhom);
}
export async function docMot(bang: string, khoa: string): Promise<Dong | null> {
  const r = await (await db()).prepare("SELECT du_lieu FROM ban_sao WHERE bang = ? AND khoa = ?").bind(bang, khoa).first<{ du_lieu: string }>();
  return r ? JSON.parse(r.du_lieu) : null;
}

/* ---------- thời gian theo máy khách ---------------------------------- */

/** Múi giờ của trình duyệt (cookie `tz`, đặt bởi src/app/dat-mui-gio.tsx).
 * App tính "hôm nay" theo giờ máy; mặc định giờ Việt Nam. */
export const layMuiGio = cache(async (): Promise<string> => {
  const tz = (await cookies()).get("tz")?.value;
  try {
    if (tz) {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return tz;
    }
  } catch {}
  return "Asia/Ho_Chi_Minh";
});

/** YYYY-MM-DD theo múi giờ của khách. */
export function ngayDiaPhuong(tz: string, luc: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(luc);
}

function soNgayTu(ngayA: string, ngayB: string) {
  return Math.round((Date.parse(`${ngayB}T00:00:00Z`) - Date.parse(`${ngayA}T00:00:00Z`)) / 86_400_000);
}

/** = daysSinceLocal của app. */
export function soNgayKichHoat(activatedAt: string, tz: string): number {
  return Math.max(0, soNgayTu(ngayDiaPhuong(tz, new Date(activatedAt)), ngayDiaPhuong(tz)));
}

export function gioDiaPhuong(tz: string): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date()));
}

/* ---------- hồ sơ, thị trường ------------------------------------------ */

export type ThiTruong = "VN" | "US" | "MALAY";

export const layHoSo = cache(async (uid: string): Promise<Dong | null> => docMot("profiles", uid));

export async function layThiTruong(uid: string): Promise<ThiTruong> {
  const p = await layHoSo(uid);
  const c = p?.country;
  if (c === "US" || c === "MALAY" || c === "VN") return c;
  if (p?.language === "en") return "US";
  if (p?.language === "ms") return "MALAY";
  return "VN";
}

/* ---------- sản phẩm & nội dung lộ trình ------------------------------ */

export type SanPham = { id: string; ten: string; tenNgan: string; tongNgay: number; daXuatBan: boolean; mauNhan: string | null };

export const laySanPham = cache(async (): Promise<SanPham[]> =>
  (await docBang("products"))
    .map((p) => ({
      id: p.id,
      ten: p.name,
      // Tên hiển thị là phần sau dấu "·" cuối (useRoadmapProducts).
      tenNgan: String(p.name).split("·").pop()!.trim(),
      tongNgay: Number(p.total_days) || 0,
      daXuatBan: p.roadmap_published !== false,
      mauNhan: p.accent_color_key ?? null,
    }))
    .sort((a, b) => a.id.localeCompare(b.id)),
);

export type GiaiDoan = { id: string; ten: string; thuTu: number; ngayDau: number; ngayCuoi: number };
export type NgayNoiDung = {
  id: string;
  soNgay: number;
  loai: string; // 'exercise' | 'rest' | ...
  giaiDoanId: string | null;
  video: string;
  muxId: string;
  congCuUrl: string;
  congCuNhan: string;
};

const MUX_ID = /^[A-Za-z0-9_-]{8,}$/;
function sach(v: unknown) {
  return typeof v === "string" && MUX_ID.test(v.trim()) ? v.trim() : "";
}

/** = resolveMarketDayContent + resolveMuxPlaybackId của app. */
function noiDungTheoThiTruong(tt: ThiTruong, d: Dong) {
  const video = tt === "US" ? d.video_url_us : tt === "MALAY" ? d.video_url_malay : d.video_url_vn;
  const url = tt === "US" ? d.support_tools_url_us : tt === "MALAY" ? d.support_tools_url_malay : d.support_tools_url_vn;
  const nhan = tt === "US" ? d.support_tools_label_us : tt === "MALAY" ? d.support_tools_label_malay : d.support_tools_label_vn;
  const vn = sach(d.mux_playback_id_vn);
  const mux =
    tt === "US"
      ? sach(d.mux_playback_id_us) || (d.video_url_us?.trim() ? "" : vn)
      : tt === "MALAY"
        ? sach(d.mux_playback_id_malay) || (d.video_url_malay?.trim() ? "" : vn)
        : vn;
  return {
    video: video ?? d.video_url_vn ?? "",
    muxId: mux,
    congCuUrl: url ?? d.support_tools_url_vn ?? "",
    congCuNhan: String(nhan ?? d.support_tools_label_vn ?? "").trim(),
  };
}

export async function layNoiDungLoTrinh(productId: string, tt: ThiTruong) {
  const [phases, days] = await Promise.all([docTheoNhom("program_phases", productId), docTheoNhom("program_days", productId)]);
  const giaiDoan: GiaiDoan[] = phases
    .map((f) => ({ id: f.id, ten: f.name, thuTu: Number(f.sort_order) || 0, ngayDau: Number(f.day_start), ngayCuoi: Number(f.day_end) }))
    .sort((a, b) => a.thuTu - b.thuTu);
  const ngay: NgayNoiDung[] = days
    .map((d) => ({ id: d.id, soNgay: Number(d.day_number), loai: d.day_type, giaiDoanId: d.phase_id ?? null, ...noiDungTheoThiTruong(tt, d) }))
    .sort((a, b) => a.soNgay - b.soNgay);
  return { giaiDoan, ngay };
}

/* ---------- giai đoạn trả phí ----------------------------------------- */

/** Giai đoạn phải mua: có phase_promos với apple_product_id HOẶC
 * google_product_id (quy tắc phía máy chủ — web không có "nền tảng"). */
export const layGiaiDoanTraPhi = cache(async (): Promise<Map<string, { banDangMo: boolean }>> => {
  const m = new Map<string, { banDangMo: boolean }>();
  for (const p of await docBang("phase_promos")) {
    if (p.apple_product_id || p.google_product_id) m.set(p.phase_id, { banDangMo: p.sales_enabled !== false });
  }
  return m;
});

export async function layDaMua(uid: string): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  for (const p of await docTheoChu("phase_purchases", uid)) if (!p.revoked_at) m.set(p.phase_id, p.purchased_at);
  return m;
}

/** daysOpenAfterPurchase: 49 giờ sau khi mua thì mở hết, trước đó mở 2 ngày đầu. */
export function moSauKhiMua(muaLuc: string, ngayDauGiaiDoan: number): number {
  return Date.now() - Date.parse(muaLuc) >= 49 * 3_600_000 ? Infinity : ngayDauGiaiDoan + 1;
}

/* ---------- chương trình của khách ------------------------------------ */

export type TrangThaiNgay = "done" | "missed" | "current" | "upcoming" | "locked";

export function trangThaiNgay(soNgay: number, trangThaiDb: string | undefined, homNay: number): TrangThaiNgay {
  if (trangThaiDb === "done") return "done";
  if (soNgay < homNay) return "missed";
  if (soNgay === homNay) return "current";
  if (soNgay === homNay + 1) return "upcoming";
  return "locked";
}

export type ChuongTrinh = {
  id: string; // user_programs.id
  sanPham: SanPham;
  kichHoatLuc: string;
  ngayHienTai: number; // theo lịch, không dùng cột current_day
  chuoi: number;
  tuanThu: number;
};

export const layChuongTrinh = cache(async (uid: string): Promise<ChuongTrinh[]> => {
  const tz = await layMuiGio();
  const [rows, sp] = await Promise.all([docTheoChu("user_programs", uid), laySanPham()]);
  return rows
    .sort((a, b) => String(a.activated_at).localeCompare(String(b.activated_at)) || String(a.id).localeCompare(String(b.id)))
    .map((r) => {
      const sanPham = sp.find((p) => p.id === r.product_id) ?? { id: r.product_id, ten: r.product_id, tenNgan: r.product_id, tongNgay: 28, daXuatBan: true, mauNhan: null };
      return {
        id: r.id,
        sanPham,
        kichHoatLuc: r.activated_at,
        ngayHienTai: Math.min(soNgayKichHoat(r.activated_at, tz) + 1, sanPham.tongNgay),
        chuoi: Number(r.streak) || 0,
        tuanThu: Number(r.adherence_pct) || 0,
      };
    });
});

export type NgayCuaToi = NgayNoiDung & {
  trangThai: TrangThaiNgay;
  trangThaiDb: string | undefined;
  giaiDoanTraPhi: boolean;
  daMuaMo: boolean; // giai đoạn trả phí đã mua và ngày này đã mở
  moDuoc: boolean; // dayOpenable của màn Ngày
  biAn: boolean; // ngày thuộc giai đoạn trả phí chưa mua — app ẩn khỏi danh sách
  diemDau: number | null;
};

/** Toàn bộ dữ liệu một chương trình, gom một lần cho Home, Lộ trình, Ngày, Hồ sơ. */
export async function layTienDo(uid: string, ct: ChuongTrinh) {
  const tt = await layThiTruong(uid);
  const [noiDung, upd, dau, traPhi, daMua, hoSo] = await Promise.all([
    layNoiDungLoTrinh(ct.sanPham.id, tt),
    docTheoNhom("user_program_days", ct.id),
    docTheoNhom("pain_logs", ct.id),
    layGiaiDoanTraPhi(),
    layDaMua(uid),
    layHoSo(uid),
  ]);
  const laReview = hoSo?.account_type === "review";
  const trangThaiTheoNgay = new Map(upd.map((u) => [u.program_day_id, u.status as string]));
  const dauTheoNgay = new Map(dau.map((p) => [p.program_day_id, Number(p.score)]));
  const ngayDauGD = new Map(noiDung.giaiDoan.map((g) => [g.id, Math.min(...noiDung.ngay.filter((n) => n.giaiDoanId === g.id).map((n) => n.soNgay))]));

  const ngay: NgayCuaToi[] = noiDung.ngay.map((n) => {
    const db = trangThaiTheoNgay.get(n.id);
    const trangThai = trangThaiNgay(n.soNgay, db, ct.ngayHienTai);
    const traPhiGD = !!n.giaiDoanId && traPhi.has(n.giaiDoanId);
    const mua = n.giaiDoanId ? daMua.get(n.giaiDoanId) : undefined;
    const daMuaMo = traPhiGD && !!mua && n.soNgay <= moSauKhiMua(mua, ngayDauGD.get(n.giaiDoanId!) ?? n.soNgay);
    const moDuoc = traPhiGD ? laReview || daMuaMo || db === "done" : trangThai === "current" || trangThai === "done" || trangThai === "missed" || laReview;
    return { ...n, trangThai, trangThaiDb: db, giaiDoanTraPhi: traPhiGD, daMuaMo, moDuoc, biAn: traPhiGD && !mua, diemDau: dauTheoNgay.get(n.id) ?? null };
  });

  // useAccessibleProgress: tổng số ngày khách có thể tới.
  const ngayTruyCap = ngay.filter((n) => !n.giaiDoanTraPhi || daMua.has(n.giaiDoanId!)).length || ct.sanPham.tongNgay;
  let ngaySo = Math.min(ct.ngayHienTai, ngayTruyCap);
  if (laReview) {
    const xa = Math.max(0, ...ngay.filter((n) => n.trangThaiDb === "done" || n.diemDau != null).map((n) => n.soNgay));
    ngaySo = Math.min(ngayTruyCap, Math.max(ngaySo, xa + 1));
  }
  const homNay = ngay.find((n) => n.soNgay === ngaySo) ?? ngay.find((n) => n.trangThai === "current") ?? ngay[ngay.length - 1] ?? null;
  const diemDauGanNhat = [...ngay].reverse().find((n) => n.diemDau != null)?.diemDau ?? null;
  const soBuoiXong = ngay.filter((n) => n.trangThaiDb === "done").length;
  const gdHomNay = homNay?.giaiDoanId ? noiDung.giaiDoan.findIndex((g) => g.id === homNay.giaiDoanId) : -1;

  return {
    chuongTrinh: ct,
    giaiDoan: noiDung.giaiDoan,
    ngay,
    homNay,
    ngaySo,
    tongNgayTruyCap: ngayTruyCap,
    diemDauGanNhat,
    soBuoiXong,
    giaiDoanSo: gdHomNay >= 0 ? gdHomNay + 1 : 1,
    laReview,
    traPhi,
    daMua,
  };
}

export type TienDo = Awaited<ReturnType<typeof layTienDo>>;

/** Chọn chương trình như Home của app: đã chọn → mặc định đã xuất bản → bất kỳ đã xuất bản → đầu tiên. */
export async function chonChuongTrinh(uid: string, daChon?: string | null): Promise<ChuongTrinh | null> {
  const ds = await layChuongTrinh(uid);
  const hoSo = await layHoSo(uid);
  const laReview = hoSo?.account_type === "review";
  // useRoadmapProducts: chưa xuất bản thì chỉ chủ máy (không phải review) thấy.
  const thay = ds.filter((c) => c.sanPham.daXuatBan || !laReview);
  return thay.find((c) => c.sanPham.id === daChon) ?? thay.find((c) => c.sanPham.daXuatBan) ?? thay[0] ?? null;
}

/* ---------- nước -------------------------------------------------------- */

export const MUC_TIEU_NUOC = 8;

export async function layNuocHomNay(uid: string): Promise<number> {
  const ngay = ngayDiaPhuong(await layMuiGio());
  const rows = await docNhieu("SELECT du_lieu FROM ban_sao WHERE bang = 'water_logs' AND chu = ? AND nhom = ?", uid, ngay);
  return rows.reduce((m, r) => Math.max(m, Number(r.cups_logged) || 0), 0);
}

/* ---------- cấu hình app ------------------------------------------------ */

export const layCauHinh = cache(async (): Promise<Map<string, string>> => {
  const m = new Map<string, string>();
  for (const r of await docBang("app_config")) m.set(r.key, r.value_vi ?? "");
  return m;
});

/* ---------- thông báo -------------------------------------------------- */

export async function layThongBao(uid: string) {
  const tuan = Date.now() - 7 * 86_400_000;
  return (await docTheoChu("notifications", uid))
    .filter((n) => Date.parse(n.created_at) >= tuan)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

export async function demThongBaoChuaDoc(uid: string) {
  return (await layThongBao(uid)).filter((n) => !n.read).length;
}

/* ---------- cửa hàng --------------------------------------------------- */

export async function layCuaHang(tt: ThiTruong) {
  const [cats, items, camps] = await Promise.all([docTheoNhom("store_categories", tt), docTheoNhom("store_items", tt), docTheoNhom("store_campaigns", tt)]);
  const bayGio = Date.now();
  const chienDich =
    camps
      .filter((c) => Date.parse(c.starts_at) <= bayGio && Date.parse(c.ends_at) > bayGio)
      .sort((a, b) => String(b.starts_at).localeCompare(String(a.starts_at)))[0] ?? null;
  const theoThuTu = (a: Dong, b: Dong) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);
  return { danhMuc: cats.sort(theoThuTu), mon: items.sort(theoThuTu), chienDich };
}

/* ---------- cộng đồng -------------------------------------------------- */

/** rank_score của view community_feed_ranked, tính lúc đọc vì phụ thuộc now(). */
export function diemXepHang(p: Dong): number {
  const tuoiGio = Math.max(0, (Date.now() - Date.parse(p.created_at)) / 3_600_000);
  const thich = Math.max((Number(p.likes_count) || 0) - (Number(p.seed_likes) || 0), 0);
  return (thich + 2 * (Number(p.comments_count) || 0) + 3 * (Number(p.saves_count) || 0) + 1) / Math.pow(tuoiGio + 2, 1.5);
}

/** Bài khách được thấy: đã duyệt & không ẩn, hoặc của chính mình (RLS "public read posts"). */
export function thayDuoc(p: Dong, uid: string) {
  return (!p.hidden && p.status === "approved") || p.author_id === uid;
}

export function dungThiTruong(p: Dong, tt: ThiTruong) {
  return !p.target_markets || (Array.isArray(p.target_markets) && p.target_markets.includes(tt));
}

export async function layBangTin(uid: string) {
  const tt = await layThiTruong(uid);
  const [posts, an, chan, camXuc, luu] = await Promise.all([
    docBang("community_posts"),
    docTheoChu("hidden_community_posts", uid),
    docTheoChu("blocked_community_users", uid),
    docTheoChu("post_likes", uid),
    docTheoChu("post_saves", uid),
  ]);
  const daAn = new Set(an.map((h) => h.post_id));
  const daChan = new Set(chan.map((b) => b.blocked_id));
  const bai = posts
    .filter((p) => thayDuoc(p, uid) && dungThiTruong(p, tt) && !daAn.has(p.id) && !daChan.has(p.author_id))
    .map((p): Dong => ({ ...p, rank_score: diemXepHang(p) }))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.rank_score - a.rank_score);
  return {
    thiTruong: tt,
    bai,
    camXucCuaToi: new Map(camXuc.map((l) => [l.post_id as string, l.reaction as string])),
    daLuu: new Set(luu.map((s) => s.post_id as string)),
  };
}

/** Đếm cảm xúc theo loại cho một tập bài. */
export async function demCamXuc(postIds: string[]) {
  const ra = new Map<string, Record<string, number>>();
  if (!postIds.length) return ra;
  const rows = await docNhieu(
    `SELECT du_lieu FROM ban_sao WHERE bang = 'post_likes' AND nhom IN (${postIds.map(() => "?").join(",")})`,
    ...postIds,
  );
  for (const r of rows) {
    const m = ra.get(r.post_id) ?? {};
    m[r.reaction] = (m[r.reaction] ?? 0) + 1;
    ra.set(r.post_id, m);
  }
  return ra;
}

export async function layBinhLuan(postId: string, uid: string) {
  const [cmts, an, chan, camXucCuaToi] = await Promise.all([
    docTheoNhom("post_comments", postId),
    docTheoChu("hidden_community_comments", uid),
    docTheoChu("blocked_community_users", uid),
    docTheoChu("comment_likes", uid),
  ]);
  const daAn = new Set(an.map((h) => h.comment_id));
  const daChan = new Set(chan.map((b) => b.blocked_id));
  const ds = cmts
    .filter((c) => !c.hidden && !daAn.has(c.id) && !daChan.has(c.author_id))
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const goc = ds.filter((c) => !c.parent_comment_id);
  return {
    binhLuan: goc.map((c) => ({ ...c, traLoi: ds.filter((r) => r.parent_comment_id === c.id) })),
    camXucCuaToi: new Map(camXucCuaToi.map((l) => [l.comment_id as string, l.reaction as string])),
  };
}

/** Lần kích hoạt gần nhất trên web bị Supabase từ chối (hang_doi_ghi hỏng hẳn). */
export async function layLoiKichHoat(uid: string): Promise<string | null> {
  const r = await (await db())
    .prepare("SELECT loi FROM hang_doi_ghi WHERE user_id = ? AND loai = 'kich_hoat' AND trang_thai = 2 ORDER BY ma DESC LIMIT 1")
    .bind(uid)
    .first<{ loi: string | null }>();
  return r ? (r.loi ?? "?") : null;
}
