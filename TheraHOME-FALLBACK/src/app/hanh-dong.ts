"use server";

import { revalidatePath } from "next/cache";
import { batBuocDangNhap } from "@/lib/phien";
import { xepHang, type DongTam } from "@/lib/ghi";
import {
  MUC_TIEU_NUOC,
  docMot,
  laySanPham,
  layThiTruong,
  docTheoNhom,
  layChuongTrinh,
  layHoSo,
  layMuiGio,
  layTienDo,
  ngayDiaPhuong,
} from "@/lib/du-lieu";
import { db } from "@/lib/d1";

/* Mọi thao tác ghi của web. Mỗi hàm: kiểm quyền trên D1 (đúng luật app),
 * sửa lạc quan bản sao, xếp một lệnh cho web_ghi_ho. Không gọi Supabase.
 * (09/12/2026) */

type KQ = { loi?: string; id?: string };

async function chuongTrinhCuaToi(uid: string, upId: string) {
  const ct = (await layChuongTrinh(uid)).find((c) => c.id === upId);
  if (!ct) throw new Error("not_authorized");
  return ct;
}

/* ---------- nước -------------------------------------------------------- */

export async function datNuoc(coc: number): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const so = Math.max(0, Math.min(MUC_TIEU_NUOC, Math.round(coc)));
  const ngay = ngayDiaPhuong(await layMuiGio());
  const cu = await (await db())
    .prepare("SELECT khoa, du_lieu FROM ban_sao WHERE bang = 'water_logs' AND chu = ? AND nhom = ? LIMIT 1")
    .bind(nd.id, ngay)
    .first<{ khoa: string; du_lieu: string }>();
  const dong = cu
    ? { bang: "water_logs", khoa: cu.khoa, chu: nd.id, nhom: ngay, du_lieu: { ...JSON.parse(cu.du_lieu), cups_logged: so } }
    : undefined;
  await xepHang(
    nd.id,
    "nuoc",
    { ngay, coc: so },
    dong
      ? { ghi: [dong] }
      : { tam: { bang: "water_logs", khoa: `tam:${crypto.randomUUID()}`, chu: nd.id, nhom: ngay, du_lieu: { user_id: nd.id, log_date: ngay, cups_logged: so } } },
    (c) => c.ngay === ngay,
  );
  revalidatePath("/");
  return {};
}

/* ---------- điểm đau (cổng trước khi mở ngày) -------------------------- */

export async function ghiDiemDau(upId: string, dayId: string, diem: number): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const ct = await chuongTrinhCuaToi(nd.id, upId);
  const td = await layTienDo(nd.id, ct);
  const ngay = td.ngay.find((n) => n.id === dayId);
  if (!ngay) return { loi: "day_not_in_program" };
  if (ngay.diemDau != null) return {};
  const id = crypto.randomUUID();
  const score = Math.max(0, Math.min(10, Math.round(diem)));
  await xepHang(
    nd.id,
    "diem_dau",
    { id, user_program_id: upId, product_id: ct.sanPham.id, program_day_id: dayId, diem: score },
    {
      tam: {
        bang: "pain_logs",
        khoa: id,
        chu: nd.id,
        nhom: upId,
        du_lieu: { id, user_id: nd.id, user_program_id: upId, program_day_id: dayId, score, logged_at: new Date().toISOString() },
      },
    },
  );
  revalidatePath("/", "layout");
  return {};
}

/* ---------- xong ngày (xem YouTube) ------------------------------------ */

async function danhDauXongLacQuan(upId: string, dayId: string) {
  const upd = (await docTheoNhom("user_program_days", upId)).find((u) => u.program_day_id === dayId);
  if (upd) {
    return { ghi: [{ bang: "user_program_days", khoa: upd.id, nhom: upId, du_lieu: { ...upd, status: "done", completed_at: upd.completed_at ?? new Date().toISOString() } }] };
  }
  const id = `tam:${crypto.randomUUID()}`;
  return { tam: { bang: "user_program_days", khoa: id, nhom: upId, du_lieu: { id, user_program_id: upId, program_day_id: dayId, status: "done", completed_at: new Date().toISOString() } } };
}

export async function xongNgay(upId: string, dayId: string): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const ct = await chuongTrinhCuaToi(nd.id, upId);
  const td = await layTienDo(nd.id, ct);
  const ngay = td.ngay.find((n) => n.id === dayId);
  if (!ngay) return { loi: "day_not_in_program" };
  if (ngay.trangThaiDb === "done") return {};
  // progressLocked của màn Ngày: chỉ ngày hôm nay/đã lỡ, hoặc ngày trả phí đã
  // mua, mới ghi tiến độ. Review thì luôn được.
  const ghiDuoc = td.laReview || (ngay.giaiDoanTraPhi ? ngay.daMuaMo : ngay.trangThai === "current" || ngay.trangThai === "missed");
  if (!ghiDuoc) return { loi: "day_not_unlocked" };
  await xepHang(nd.id, "xong_ngay", { user_program_id: upId, product_id: ct.sanPham.id, program_day_id: dayId }, await danhDauXongLacQuan(upId, dayId));
  revalidatePath("/", "layout");
  return {};
}

/* ---------- xem video Mux (luật 5 phút) -------------------------------- */

export async function ghiXemVideo(input: {
  upId: string;
  dayId: string;
  playbackId: string;
  thoiLuong: number;
  viTri: number;
  buckets: number[];
  phienMoi: boolean;
}): Promise<KQ & { xong?: boolean }> {
  const nd = await batBuocDangNhap();
  const ct = await chuongTrinhCuaToi(nd.id, input.upId);
  if (!/^[A-Za-z0-9_-]{8,}$/.test(input.playbackId)) return { loi: "invalid_playback" };
  const thoiLuong = Math.max(0, Math.min(14_400, Math.round(input.thoiLuong)));
  const viTri = Math.max(0, Math.min(thoiLuong, Math.round(input.viTri)));
  const toiDa = Math.floor(thoiLuong / 10);
  const moi = [...new Set(input.buckets.map((b) => Math.round(b)).filter((b) => b >= 0 && b <= toiDa))].slice(0, 2000);

  // Gộp với bản đang có trên D1, cùng cách record_day_video_watch gộp.
  const khoa = `${input.upId}|${input.dayId}`;
  const cu = await docMot("day_video_watch", khoa);
  const buckets = cu && cu.playback_id === input.playbackId ? [...new Set([...(cu.buckets ?? []), ...moi])] : moi;
  const daXem = Math.min(buckets.length * 10, thoiLuong || buckets.length * 10);
  const canXem = thoiLuong <= 0 ? 300 : Math.min(300, Math.ceil(thoiLuong * 0.9));

  const td = await layTienDo(nd.id, ct);
  const ngay = td.ngay.find((n) => n.id === input.dayId);
  if (!ngay) return { loi: "day_not_in_program" };
  const xongGio =
    ngay.trangThaiDb !== "done" && daXem >= canXem && (td.laReview || ngay.soNgay <= ct.ngayHienTai || ngay.daMuaMo);

  const dongXem = {
    bang: "day_video_watch",
    khoa,
    chu: nd.id,
    nhom: input.upId,
    du_lieu: {
      ...(cu ?? {}),
      user_program_id: input.upId,
      program_day_id: input.dayId,
      user_id: nd.id,
      playback_id: input.playbackId,
      duration_sec: thoiLuong,
      buckets,
      watched_sec: daXem,
      last_position_sec: viTri,
      max_position_sec: Math.max(Number(cu?.max_position_sec) || 0, viTri),
      last_watched_at: new Date().toISOString(),
    },
  };
  const xong: { ghi?: DongTam[]; tam?: DongTam } = xongGio ? await danhDauXongLacQuan(input.upId, input.dayId) : {};
  await xepHang(
    nd.id,
    "xem_video",
    {
      user_program_id: input.upId,
      product_id: ct.sanPham.id,
      program_day_id: input.dayId,
      playback_id: input.playbackId,
      thoi_luong: thoiLuong,
      vi_tri: viTri,
      buckets,
      phien_moi: input.phienMoi,
    },
    { tam: xong.tam, ghi: [dongXem, ...(xong.ghi ?? [])] },
    (c) => c.user_program_id === input.upId && c.program_day_id === input.dayId && !input.phienMoi,
  );
  if (xongGio) revalidatePath("/", "layout");
  return { xong: xongGio };
}

/* ---------- hồ sơ ------------------------------------------------------- */

const COT_HO_SO = [
  "full_name",
  "phone",
  "treatment_area",
  "goal",
  "language",
  "data_sharing_enabled",
  "notify_comments",
  "notify_replies",
  "notify_reactions",
  "notify_community",
] as const;

export async function suaHoSo(thayDoi: Partial<Record<(typeof COT_HO_SO)[number], string | boolean | null>>): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const sach: Record<string, unknown> = {};
  for (const k of COT_HO_SO) if (k in thayDoi) sach[k] = thayDoi[k];
  if (typeof sach.full_name === "string") sach.full_name = sach.full_name.trim().slice(0, 80);
  if (!Object.keys(sach).length) return {};
  const hs = await layHoSo(nd.id);
  await xepHang(nd.id, "ho_so", sach, { ghi: hs ? [{ bang: "profiles", khoa: nd.id, chu: nd.id, du_lieu: { ...hs, ...sach } }] : [] });
  if (typeof sach.full_name === "string") {
    await (await db()).prepare("UPDATE tai_khoan SET ten = ? WHERE id = ?").bind(sach.full_name, nd.id).run();
  }
  revalidatePath("/", "layout");
  return {};
}

/* ---------- thông báo --------------------------------------------------- */

export async function docHetThongBao(): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const d = await db();
  const r = await d.prepare("SELECT khoa, du_lieu FROM ban_sao WHERE bang = 'notifications' AND chu = ?").bind(nd.id).all<{ khoa: string; du_lieu: string }>();
  const chuaDoc = (r.results ?? []).map((x) => ({ khoa: x.khoa, d: JSON.parse(x.du_lieu) })).filter((x) => !x.d.read);
  if (!chuaDoc.length) return {};
  await xepHang(nd.id, "doc_thong_bao", { tat_ca: true }, { ghi: chuaDoc.map((x) => ({ bang: "notifications", khoa: x.khoa, chu: nd.id, du_lieu: { ...x.d, read: true } })) });
  revalidatePath("/", "layout");
  return {};
}

/* ---------- cộng đồng --------------------------------------------------- */

// Cảm xúc bài viết: xem datCamXucBai trong src/app/(app)/cong-dong/hanh-dong.ts
// (bộ khoá heart/like/support/haha/celebrate của app).

export async function luuBai(postId: string, luu: boolean): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const cu = (await docTheoNhom("post_saves", postId)).find((s) => s.user_id === nd.id);
  const lacQuan = luu
    ? cu
      ? {}
      : { tam: { bang: "post_saves", khoa: `tam:${crypto.randomUUID()}`, chu: nd.id, nhom: postId, du_lieu: { post_id: postId, user_id: nd.id } } }
    : { xoa: cu ? [{ bang: "post_saves", khoa: String(cu.id) }] : [] };
  await xepHang(nd.id, "luu_bai", { post_id: postId, luu }, lacQuan, (c) => c.post_id === postId);
  revalidatePath("/cong-dong", "layout");
  return {};
}

const TU_CAM = /(địt|đụ|cặc|lồn|lừa\s*đảo|giết\s*người)/i;

export async function binhLuan(postId: string, noiDung: string, parentId?: string | null): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const text = noiDung.trim().slice(0, 2000);
  if (!text) return { loi: "comment_content_required" };
  // filter_unsafe_community_content chặn ở máy chủ; chặn sớm ở đây để khách
  // không thấy bình luận của mình "đăng" rồi biến mất ở lần đồng bộ sau.
  if (TU_CAM.test(text)) return { loi: "unsafe_community_content" };
  const bai = await docMot("community_posts", postId);
  if (!bai || bai.hidden) return { loi: "community_post_not_found" };
  if (parentId) {
    const cha = await docMot("post_comments", parentId);
    if (!cha || cha.post_id !== postId || cha.parent_comment_id) return { loi: "invalid_parent_comment" };
  }
  const hs = await layHoSo(nd.id);
  const id = `tam:${crypto.randomUUID()}`;
  await xepHang(
    nd.id,
    "binh_luan",
    { post_id: postId, noi_dung: text, parent_id: parentId ?? null },
    {
      tam: {
        bang: "post_comments",
        khoa: id,
        chu: nd.id,
        nhom: postId,
        du_lieu: {
          id,
          post_id: postId,
          author_id: nd.id,
          parent_comment_id: parentId ?? null,
          author_name: hs?.full_name ?? "Thành viên TheraHOME",
          author_avatar_url: hs?.avatar_url ?? null,
          text,
          likes_count: 0,
          created_at: new Date().toISOString(),
        },
      },
      ghi: [{ bang: "community_posts", khoa: postId, chu: bai.author_id, du_lieu: { ...bai, comments_count: (Number(bai.comments_count) || 0) + 1 } }],
    },
  );
  revalidatePath("/cong-dong", "layout");
  return {};
}

export async function dangBai(noiDung: string): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const text = noiDung.trim().slice(0, 5000);
  if (!text) return { loi: "post_content_required" };
  if (TU_CAM.test(text)) return { loi: "unsafe_community_content" };
  const hs = await layHoSo(nd.id);
  const id = crypto.randomUUID();
  await xepHang(
    nd.id,
    "dang_bai",
    { id, noi_dung: text, loai_bai: "text" },
    {
      tam: {
        bang: "community_posts",
        khoa: id,
        chu: nd.id,
        du_lieu: {
          id,
          author_id: nd.id,
          author_name: hs?.full_name ?? "Thành viên TheraHOME",
          author_avatar_url: hs?.avatar_url ?? null,
          text,
          tag: "story",
          post_type: "text",
          // Bài của khách luôn chờ duyệt (set_post_moderation_status), trừ review.
          status: hs?.account_type === "review" ? "approved" : "pending",
          likes_count: 0,
          comments_count: 0,
          saves_count: 0,
          pinned: false,
          media_urls: [],
          created_at: new Date().toISOString(),
        },
      },
    },
  );
  revalidatePath("/cong-dong", "layout");
  return { id };
}

export async function xoaBai(postId: string): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const bai = await docMot("community_posts", postId);
  if (!bai || bai.author_id !== nd.id) return { loi: "not_authorized" };
  await xepHang(nd.id, "xoa_bai", { post_id: postId }, { xoa: [{ bang: "community_posts", khoa: postId }] });
  revalidatePath("/cong-dong", "layout");
  return {};
}

export async function anBai(postId: string, baoCao?: string | null): Promise<KQ> {
  const nd = await batBuocDangNhap();
  if (baoCao) await xepHang(nd.id, "bao_cao", { loai_noi_dung: "post", content_id: postId, ly_do: baoCao.slice(0, 200) });
  await xepHang(nd.id, "an_bai", { post_id: postId }, { tam: { bang: "hidden_community_posts", khoa: `${nd.id}|${postId}`, chu: nd.id, nhom: postId, du_lieu: { user_id: nd.id, post_id: postId } } });
  revalidatePath("/cong-dong", "layout");
  return {};
}

export async function chanNguoi(nguoiId: string): Promise<KQ> {
  const nd = await batBuocDangNhap();
  if (nguoiId === nd.id) return { loi: "self" };
  await xepHang(nd.id, "chan", { blocked_id: nguoiId }, { tam: { bang: "blocked_community_users", khoa: `${nd.id}|${nguoiId}`, chu: nd.id, nhom: nguoiId, du_lieu: { blocker_id: nd.id, blocked_id: nguoiId } } });
  revalidatePath("/cong-dong", "layout");
  return {};
}

/* ---------- kích hoạt máy ---------------------------------------------- */

const MA_VUNG: Record<string, string> = { US: "1", VN: "84", MALAY: "60" };

/** ProductActivateCard của app: nhập số điện thoại (đổi sang E.164 theo thị
 * trường của khách) hoặc email đã dùng khi đặt hàng. Danh sách đơn hàng chỉ
 * nằm trên Supabase, nên web cho mở lộ trình NGAY bằng một dòng
 * user_programs tạm, rồi xếp lệnh kich_hoat. Lần đồng bộ sau Supabase chạy
 * activate_product_by_contact như app: đúng thì dòng tạm thay bằng dòng thật
 * (ngày tập/điểm đau đã ghi tự chuyển sang, xem web_ghi_ho), sai thì dòng tạm
 * bị gỡ và màn kích hoạt hiện lý do. Nhờ vậy khách mới vẫn bắt đầu tập được
 * khi Supabase sập. (10/12/2026) */
export async function kichHoat(productId: string, lienHeNhap: string): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const sp = (await laySanPham()).find((p) => p.id === productId && p.daXuatBan);
  if (!sp) return { loi: "Sản phẩm này chưa mở lộ trình." };
  if ((await layChuongTrinh(nd.id)).some((c) => c.sanPham.id === productId)) return {};
  const go = lienHeNhap.trim();
  if (!go) return { loi: "Bạn hãy nhập số điện thoại hoặc email đã dùng khi đặt hàng." };
  let lienHe = go;
  if (!go.includes("@")) {
    const so = go.replace(/[^0-9]/g, "").replace(/^0+/, "");
    if (so.length < 7) return { loi: "Số điện thoại chưa đúng." };
    lienHe = `+${MA_VUNG[await layThiTruong(nd.id)] ?? "84"}${so}`;
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(go)) {
    return { loi: "Email chưa đúng định dạng." };
  }
  const id = crypto.randomUUID();
  await xepHang(
    nd.id,
    "kich_hoat",
    { product_id: productId, lien_he: lienHe },
    {
      tam: {
        bang: "user_programs",
        khoa: id,
        chu: nd.id,
        nhom: productId,
        du_lieu: { id, user_id: nd.id, product_id: productId, activated_at: new Date().toISOString(), current_day: 1, streak: 0, adherence_pct: 0, cho_xac_nhan: true },
      },
    },
  );
  revalidatePath("/", "layout");
  return {};
}
