/* Thứ dùng chung cho tab Cộng đồng, cả phía máy chủ lẫn trình duyệt.
 * Màu: homeGlassColors (TheraHOME-APP/src/theme/colors.ts). Cảm xúc:
 * POST_REACTIONS (src/hooks/useCommunity.ts). Thời gian: src/lib/timeAgo.ts.
 * (09/12/2026) */

export const MAU = {
  troi: ["#1A1529", "#120F1E", "#0A0912"] as const, // purpleSky
  tim: "#8B5CF6", // purple
  timDam: "#7C3AED", // purpleStrong
  timNhat: "rgba(139,92,246,0.16)", // purpleSoft
  mat: "rgba(20,40,56,0.38)", // surface
  noi: "rgba(255,255,255,0.06)", // surfaceRaised
  vien: "rgba(255,255,255,0.12)", // hairline
  chu: "#FFFFFF",
  chuMo: "rgba(255,255,255,0.65)", // textMuted
  chuNhat: "rgba(255,255,255,0.55)", // textFaint
  do: "#FF5A5F", // dotMissed
  huyHieu: "#FF6B6B", // badge
  xanh: "#2F8FFF", // tick
  menu: "#1C1A26",
  bauTroi: "#060D14", // sky[4] — nền các màn "glass"
};

/** Thứ tự và emoji y như POST_REACTIONS. Khoá DB giữ nguyên tên cũ. */
export const CAM_XUC = [
  { khoa: "like", emoji: "👍", nhan: "Thích" },
  { khoa: "heart", emoji: "❤️", nhan: "Yêu thích" },
  { khoa: "support", emoji: "💪", nhan: "Cố lên" },
  { khoa: "haha", emoji: "😊", nhan: "Đồng cảm" },
  { khoa: "celebrate", emoji: "👏", nhan: "Tuyệt vời" },
] as const;
export type CamXuc = (typeof CAM_XUC)[number]["khoa"];
export const KHOA_CAM_XUC = new Set<string>(CAM_XUC.map((c) => c.khoa));

/** = timeAgo + vi: justNow / minutesAgo / hoursAgo / daysAgo. */
export function thoiGianTruoc(iso: string): string {
  const phut = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (phut < 1) return "Vừa xong";
  if (phut < 60) return `${phut} phút`;
  const gio = Math.floor(phut / 60);
  if (gio < 24) return `${gio} giờ`;
  return `${Math.floor(gio / 24)} ngày`;
}

/** Số gọn "2.2K" như PostActionBar.short(). */
export function soGon(n: number): string {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return `${k >= 10 ? Math.round(k) : Math.round(k * 10) / 10}K`;
}

/** = isVideoUri của app: đoán theo đuôi tệp. */
export function laVideo(url: string) {
  return /\.(mp4|mov|m4v|webm)(?:$|\?)/i.test(url);
}

export type AnhChup = {
  productName: string;
  dayNumber: number;
  totalDays: number;
  daysCompleted: number;
  streak: number;
  painBefore: number | null;
  painAfter: number | null;
};

/** Bài đã dịch sang dạng màn hình cần (CommunityPostRow của app, rút gọn). */
export type Bai = {
  id: string;
  tacGiaId: string | null;
  chinhThuc: boolean;
  tenTacGia: string;
  anhTacGia: string | null;
  tieuDe: string | null;
  noiDung: string;
  media: string[];
  mediaFeed: string[];
  poster: string[];
  loai: string; // text | image | progress | exercise | checkin
  anhChup: AnhChup | null;
  ngayMoc: number | null;
  giaiDoanMoc: string | null;
  soThich: number;
  soBinhLuan: number;
  soLuu: number;
  trangThai: "pending" | "approved" | "rejected";
  taoLuc: string;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dong = Record<string, any>;

function mangChuoi(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x) : [];
}

/** = mapPost + resolvePostMarketContent + mediaOrLegacyImage của useCommunity. */
export function chuyenBai(r: Dong, tt: string): Bai {
  let tieuDe: string | null = r.title ?? null;
  let noiDung: string = r.text ?? "";
  if (tt === "US" && (r.title_us || r.text_us)) {
    tieuDe = r.title_us ?? r.title ?? null;
    noiDung = r.text_us || r.text || "";
  } else if (tt === "MALAY" && (r.title_malay || r.text_malay)) {
    tieuDe = r.title_malay ?? r.title ?? null;
    noiDung = r.text_malay || r.text || "";
  }
  const media = mangChuoi(r.media_urls).length ? mangChuoi(r.media_urls) : r.image_url ? [r.image_url] : [];
  const feed = mangChuoi(r.media_feed_urls);
  return {
    id: String(r.id),
    tacGiaId: r.author_id ?? null,
    chinhThuc: !!r.is_official,
    tenTacGia: r.is_official ? "TheraHOME" : (r.author_name ?? "Ẩn danh"),
    anhTacGia: r.is_official ? null : (r.author_avatar_url ?? null),
    tieuDe,
    noiDung,
    media,
    mediaFeed: feed.length ? feed : media,
    poster: mangChuoi(r.media_poster_urls),
    loai: r.post_type ?? "text",
    anhChup: r.progress_snapshot && typeof r.progress_snapshot === "object" ? (r.progress_snapshot as AnhChup) : null,
    ngayMoc: r.day_milestone ?? null,
    giaiDoanMoc: r.phase_milestone ?? null,
    soThich: Number(r.likes_count) || 0,
    soBinhLuan: Number(r.comments_count) || 0,
    soLuu: Number(r.saves_count) || 0,
    trangThai: r.status === "pending" || r.status === "rejected" ? r.status : "approved",
    taoLuc: String(r.created_at ?? new Date().toISOString()),
  };
}

/** Lỗi máy chủ → câu tiếng Việt, = friendlyCommunityError. */
export function loiDeHieu(ma?: string): string {
  if (!ma) return "Có lỗi xảy ra, vui lòng thử lại.";
  if (ma.includes("unsafe_community_content")) return "Nội dung có từ ngữ chưa phù hợp với Quy tắc cộng đồng. Vui lòng chỉnh sửa trước khi đăng.";
  if (ma.includes("comment_content_required")) return "Hãy nhập nội dung hoặc chọn một ảnh để bình luận.";
  if (ma.includes("community_post_not_found")) return "Bài viết này không còn khả dụng để bình luận.";
  if (ma.includes("invalid_parent_comment")) return "Bình luận bạn muốn trả lời không còn khả dụng.";
  if (ma.includes("rate_limited")) return "Bạn đang thao tác quá nhanh. Vui lòng thử lại sau ít phút.";
  return "Có lỗi xảy ra, vui lòng thử lại.";
}

/** Câu dùng chung cho thứ chỉ có trên máy (tải ảnh lên, gọi, chat...). */
export const CO_TRONG_APP = "Có trong app TheraHOME. Mở app trên điện thoại để dùng tính năng này.";
