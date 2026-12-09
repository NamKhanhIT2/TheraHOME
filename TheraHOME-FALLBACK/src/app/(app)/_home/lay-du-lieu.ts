import "server-only";
import { cookies } from "next/headers";
import { db } from "@/lib/d1";
import {
  chonChuongTrinh,
  docMot,
  diemXepHang,
  docTheoChu,
  dungThiTruong,
  layHoSo,
  layMuiGio,
  layNuocHomNay,
  layThiTruong,
  layThongBao,
  layTienDo,
  ngayDiaPhuong,
  thayDuoc,
  type ThiTruong,
} from "@/lib/du-lieu";

/* Gom mọi thứ màn Home cần, một lần, thành một object thuần để đưa xuống
 * client. Dịch từ phần đọc dữ liệu của TheraHOME-APP/app/(tabs)/home.tsx
 * (useActivatedPrograms, useAccessibleProgress, usePainLogs, useWaterLog,
 * useNotifications, useMyAppointments, useCommunityPosts). (09/12/2026) */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dong = Record<string, any>;

export type HeroHome =
  | { loai: "sap-co"; tenSanPham: string }
  | { loai: "ngay"; ngaySo: number; tongNgay: number; dayId: string; upId: string; daXong: boolean; daChamDau: boolean };

export type HenHome = { khi: string; phu: string } | null;
export type BaiHome = { id: string; tieuDe: string; moTa: string; anh: string | null; luc: string } | null;

export type DuLieuHome = {
  tenThietBi: string;
  anhDaiDien: string | null;
  chuaDoc: number;
  hero: HeroHome;
  gaugeGiaTri: number;
  gaugeToiDa: number;
  mucDau: string;
  giaiDoan: string;
  diemDau: { day: number; score: number }[];
  nuoc: number;
  soBuoiXong: number;
  daHetLoTrinh: boolean;
  hen: HenHome;
  bai: BaiHome;
};

/** Sản phẩm khách đang chọn ở Lộ trình (selectedProductId của app). Web lưu
 * trong cookie `san_pham`; chưa có thì chọn như app. */
async function sanPhamDaChon() {
  return (await cookies()).get("san_pham")?.value ?? null;
}

export async function layDuLieuHome(uid: string): Promise<DuLieuHome | null> {
  const ct = await chonChuongTrinh(uid, await sanPhamDaChon());
  if (!ct) return null;

  const tz = await layMuiGio();
  const [td, nuoc, thongBao, hoSo, hen, bai] = await Promise.all([
    layTienDo(uid, ct),
    layNuocHomNay(uid),
    layThongBao(uid),
    layHoSo(uid),
    layHenSapToi(uid, tz),
    layBaiGoiY(uid),
  ]);

  const tongNgay = td.tongNgayTruyCap;
  // heroDayNumber của app: ngày hôm nay, không vượt quá số ngày khách tới được.
  const homNay = td.homNay;
  const ngaySo = homNay && tongNgay ? Math.min(homNay.soNgay, tongNgay) : 0;
  const ngayHero = homNay ? (td.ngay.find((n) => n.soNgay === ngaySo) ?? homNay) : null;

  let hero: HeroHome;
  if (!ct.sanPham.daXuatBan || !ngayHero) {
    hero = { loai: "sap-co", tenSanPham: ct.sanPham.ten };
  } else {
    hero = {
      loai: "ngay",
      ngaySo,
      tongNgay,
      dayId: ngayHero.id,
      upId: ct.id,
      daXong: ngayHero.trangThaiDb === "done",
      daChamDau: ngayHero.diemDau != null,
    };
  }

  // usePainLogs: mọi lần chấm của chương trình, xếp theo số ngày.
  const diemDau = td.ngay.filter((n) => n.diemDau != null).map((n) => ({ day: n.soNgay, score: n.diemDau as number }));

  return {
    // deviceWordmark: phần sau dấu "·" cuối, viết hoa.
    tenThietBi: ct.sanPham.tenNgan.toUpperCase(),
    anhDaiDien: hoSo?.avatar_url ?? null,
    chuaDoc: thongBao.filter((n) => !n.read).length,
    hero,
    gaugeGiaTri: ngaySo,
    gaugeToiDa: tongNgay || ct.sanPham.tongNgay || 0,
    mucDau: diemDau.length ? String(diemDau[diemDau.length - 1].score) : "—",
    giaiDoan: homNay ? String(td.giaiDoanSo) : "—",
    diemDau,
    nuoc,
    soBuoiXong: td.soBuoiXong,
    daHetLoTrinh: tongNgay > 0 && ngaySo >= tongNgay,
    hen,
    bai,
  };
}

/* ---------- lịch hẹn (GlassAppointmentCard + useAppointments) ------------ */

const CHU_DE: Record<string, string> = {
  pain: "Đau cổ, vai, lưng",
  form: "Xem lại động tác",
  program: "Hỏi về lộ trình",
  other: "Việc khác",
};
const THU = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const PHONG_DONG_SAU_MS = 5 * 60_000; // ROOM_CLOSES_AFTER_MS

async function layHenSapToi(uid: string, tz: string): Promise<HenHome> {
  const bayGio = Date.now();
  const hen = (await docTheoChu("appointments", uid))
    .filter((a) => a.status === "booked" && Date.parse(a.ends_at) + PHONG_DONG_SAU_MS > bayGio)
    .sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)))[0];
  if (!hen) return null;
  const chuyenVien = hen.specialist_id ? await docMot("specialists", hen.specialist_id) : null;

  // formatDayNear + formatClock, theo giờ máy khách (cookie tz), không theo
  // giờ máy chủ.
  const luc = new Date(hen.starts_at);
  const ngay = ngayDiaPhuong(tz, luc);
  const lech = Math.round((Date.parse(`${ngay}T00:00:00Z`) - Date.parse(`${ngayDiaPhuong(tz)}T00:00:00Z`)) / 86_400_000);
  const phan = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(luc);
  const lay = (t: string) => phan.find((p) => p.type === t)?.value ?? "";
  const thu = THU[["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(lay("weekday"))] ?? "";
  const ngayChu = lech === 0 ? "Hôm nay" : lech === 1 ? "Ngày mai" : `${thu}, ${ngay.slice(8, 10)}/${ngay.slice(5, 7)}`;
  return {
    khi: `${ngayChu} · ${lay("hour")}:${lay("minute")}`,
    phu: `${CHU_DE[hen.topic] ?? ""} · với ${chuyenVien?.display_name ?? ""}`,
  };
}

/* ---------- bài gợi ý (useCommunityPosts + pinnedDisplay) ---------------- */

function noiDungTheoThiTruong(p: Dong, tt: ThiTruong) {
  // resolvePostMarketContent + các cột pinned_*_us/_malay của mapPost.
  let tieuDe: string | null = p.title;
  let chu: string = p.text ?? "";
  if (tt === "US" && (p.title_us || p.text_us)) {
    tieuDe = p.title_us ?? p.title;
    chu = p.text_us || p.text;
  } else if (tt === "MALAY" && (p.title_malay || p.text_malay)) {
    tieuDe = p.title_malay ?? p.title;
    chu = p.text_malay || p.text;
  }
  const pin = (goc: string, us: string, my: string) => (tt === "US" ? p[us] : tt === "MALAY" ? p[my] : null) || p[goc];
  const media: string[] = p.media_urls?.length ? p.media_urls : p.image_url ? [p.image_url] : [];
  return {
    tieuDe: pin("pinned_title", "pinned_title_us", "pinned_title_malay") || tieuDe || chu,
    moTa: pin("pinned_content", "pinned_content_us", "pinned_content_malay") || chu,
    anh: pin("pinned_thumbnail_url", "pinned_thumbnail_url_us", "pinned_thumbnail_url_malay") || p.image_url || media[0] || null,
  };
}

function tuLuc(iso: string) {
  // timeAgo của app.
  const phut = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  if (phut < 1) return "Vừa xong";
  if (phut < 60) return `${phut} phút`;
  const gio = Math.floor(phut / 60);
  if (gio < 24) return `${gio} giờ`;
  return `${Math.floor(gio / 24)} ngày`;
}

async function layBaiGoiY(uid: string): Promise<BaiHome> {
  const tt = await layThiTruong(uid);
  // Chỉ bài chính thức: lọc ngay trong D1 cho khỏi kéo cả bảng tin về Worker
  // (giới hạn 10 ms CPU). Home chỉ cần một bài.
  const r = await (await db())
    .prepare("SELECT du_lieu FROM ban_sao WHERE bang = 'community_posts' AND json_extract(du_lieu, '$.is_official') = 1")
    .all<{ du_lieu: string }>();
  const bai = (r.results ?? [])
    .map((x) => JSON.parse(x.du_lieu) as Dong)
    .filter((p) => thayDuoc(p, uid) && dungThiTruong(p, tt));
  // Bài đang ghim cho thị trường này; không có thì bài chính thức đứng đầu
  // bảng tin (ghim trước, rồi rank_score — cùng thứ tự community_feed_ranked).
  const ghim = bai.find((p) => p.pinned && (!p.pinned_markets?.length || p.pinned_markets.includes(tt)));
  const chon = ghim ?? bai.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || diemXepHang(b) - diemXepHang(a))[0];
  if (!chon) return null;
  const nd = noiDungTheoThiTruong(chon, tt);
  return { id: chon.id, tieuDe: nd.tieuDe, moTa: nd.moTa, anh: nd.anh, luc: tuLuc(chon.created_at) };
}
