"use server";

import { revalidatePath } from "next/cache";
import { batBuocDangNhap } from "@/lib/phien";
import { xepHang, type DongTam } from "@/lib/ghi";
import { docMot, docTheoNhom, layBangTin, layHoSo, layThiTruong } from "@/lib/du-lieu";
import { suaHoSo } from "@/app/hanh-dong";
import { chuyenBai, KHOA_CAM_XUC, type AnhChup, type Bai } from "@/components/cong-dong/chung";
import { diemDanhHomNay, ngayDiemDanh, ngayXongXaNhat } from "./du-lieu";
import { layAnhChup } from "./anh-chup";

/* Những lệnh ghi của Cộng đồng mà src/app/hanh-dong.ts chưa có. Mỗi lệnh:
 * kiểm quyền trên D1, sửa lạc quan bản sao, xếp một lệnh cho web_ghi_ho
 * (tên trường du_lieu khớp migration 202612091300). (09/12/2026)
 *
 * Cảm xúc bài viết có bản riêng ở đây vì camXucBai chung chỉ nhận bộ khoá
 * like/love/wow/... — app dùng heart/like/support/haha/celebrate
 * (POST_REACTIONS), nên "❤️" bấm từ web sẽ bị từ chối. */

type KQ = { loi?: string; id?: string };

/** Hàng `tam:` là bản lạc quan chưa có id thật bên Supabase — mọi lệnh nhắm
 * vào nó sẽ hỏng khi đẩy đi, nên chặn ở đây. */
const laTam = (id: string) => id.startsWith("tam:");

const TU_CAM = /(địt|đụ|cặc|lồn|lừa\s*đảo|giết\s*người)/i;

function lamMoi() {
  revalidatePath("/cong-dong", "layout");
}

/* ---------- cảm xúc bài viết --------------------------------------------- */

export async function datCamXucBai(postId: string, camXuc: string | null): Promise<KQ> {
  const nd = await batBuocDangNhap();
  if (camXuc && !KHOA_CAM_XUC.has(camXuc)) return { loi: "invalid_reaction" };
  const bai = await docMot("community_posts", postId);
  if (!bai) return { loi: "community_post_not_found" };
  const cu = (await docTheoNhom("post_likes", postId)).find((l) => l.user_id === nd.id);
  const ghi: DongTam[] = [];
  const xoa: { bang: string; khoa: string }[] = [];
  let tam: DongTam | undefined;
  if (camXuc) {
    if (cu) ghi.push({ bang: "post_likes", khoa: String(cu.id), chu: nd.id, nhom: postId, du_lieu: { ...cu, reaction: camXuc } });
    else tam = { bang: "post_likes", khoa: `tam:${crypto.randomUUID()}`, chu: nd.id, nhom: postId, du_lieu: { post_id: postId, user_id: nd.id, reaction: camXuc } };
  } else if (cu) {
    xoa.push({ bang: "post_likes", khoa: String(cu.id) });
  }
  const delta = camXuc && !cu ? 1 : !camXuc && cu ? -1 : 0;
  if (delta) ghi.push({ bang: "community_posts", khoa: postId, chu: bai.author_id, du_lieu: { ...bai, likes_count: Math.max(0, (Number(bai.likes_count) || 0) + delta) } });
  await xepHang(nd.id, "cam_xuc_bai", { post_id: postId, cam_xuc: camXuc }, { ghi, xoa, tam }, (c) => c.post_id === postId);
  lamMoi();
  return {};
}

/* ---------- bình luận: cảm xúc, sửa, xoá, ẩn, báo cáo -------------------- */

export async function datCamXucBinhLuan(commentId: string, camXuc: string | null): Promise<KQ> {
  const nd = await batBuocDangNhap();
  if (laTam(commentId)) return { loi: "cho_dong_bo" };
  if (camXuc && !KHOA_CAM_XUC.has(camXuc)) return { loi: "invalid_reaction" };
  const bl = await docMot("post_comments", commentId);
  if (!bl) return { loi: "comment_not_found" };
  const cu = (await docTheoNhom("comment_likes", commentId)).find((l) => l.user_id === nd.id);
  const ghi: DongTam[] = [];
  const xoa: { bang: string; khoa: string }[] = [];
  let tam: DongTam | undefined;
  if (camXuc) {
    if (cu) ghi.push({ bang: "comment_likes", khoa: String(cu.id), chu: nd.id, nhom: commentId, du_lieu: { ...cu, reaction: camXuc } });
    else tam = { bang: "comment_likes", khoa: `tam:${crypto.randomUUID()}`, chu: nd.id, nhom: commentId, du_lieu: { comment_id: commentId, user_id: nd.id, reaction: camXuc } };
  } else if (cu) {
    xoa.push({ bang: "comment_likes", khoa: String(cu.id) });
  }
  const delta = camXuc && !cu ? 1 : !camXuc && cu ? -1 : 0;
  if (delta) ghi.push({ bang: "post_comments", khoa: commentId, chu: bl.author_id, nhom: bl.post_id, du_lieu: { ...bl, likes_count: Math.max(0, (Number(bl.likes_count) || 0) + delta) } });
  await xepHang(nd.id, "cam_xuc_binh_luan", { comment_id: commentId, cam_xuc: camXuc }, { ghi, xoa, tam }, (c) => c.comment_id === commentId);
  lamMoi();
  return {};
}

export async function suaBinhLuan(commentId: string, noiDung: string): Promise<KQ> {
  const nd = await batBuocDangNhap();
  if (laTam(commentId)) return { loi: "cho_dong_bo" };
  const text = noiDung.trim().slice(0, 2000);
  if (!text) return { loi: "comment_content_required" };
  if (TU_CAM.test(text)) return { loi: "unsafe_community_content" };
  const bl = await docMot("post_comments", commentId);
  if (!bl || bl.author_id !== nd.id) return { loi: "not_authorized" };
  await xepHang(
    nd.id,
    "sua_binh_luan",
    { comment_id: commentId, noi_dung: text },
    { ghi: [{ bang: "post_comments", khoa: commentId, chu: nd.id, nhom: bl.post_id, du_lieu: { ...bl, text } }] },
  );
  lamMoi();
  return {};
}

export async function xoaBinhLuan(commentId: string): Promise<KQ> {
  const nd = await batBuocDangNhap();
  if (laTam(commentId)) return { loi: "cho_dong_bo" };
  const bl = await docMot("post_comments", commentId);
  if (!bl || bl.author_id !== nd.id) return { loi: "not_authorized" };
  // Xoá bình luận gốc thì máy chủ xoá cả các trả lời của nó (cascade).
  const traLoi = (await docTheoNhom("post_comments", bl.post_id)).filter((c) => c.parent_comment_id === commentId);
  const bai = await docMot("community_posts", bl.post_id);
  const ghi: DongTam[] = bai
    ? [{ bang: "community_posts", khoa: bai.id, chu: bai.author_id, du_lieu: { ...bai, comments_count: Math.max(0, (Number(bai.comments_count) || 0) - 1 - traLoi.length) } }]
    : [];
  await xepHang(nd.id, "xoa_binh_luan", { comment_id: commentId }, {
    ghi,
    xoa: [commentId, ...traLoi.map((c) => String(c.id))].map((k) => ({ bang: "post_comments", khoa: k })),
  });
  lamMoi();
  return {};
}

export async function anBinhLuan(commentId: string): Promise<KQ> {
  const nd = await batBuocDangNhap();
  if (laTam(commentId)) return { loi: "cho_dong_bo" };
  await xepHang(nd.id, "an_binh_luan", { comment_id: commentId }, {
    tam: { bang: "hidden_community_comments", khoa: `${nd.id}|${commentId}`, chu: nd.id, nhom: commentId, du_lieu: { user_id: nd.id, comment_id: commentId } },
  });
  lamMoi();
  return {};
}

/** Báo cáo bình luận. App chỉ báo cáo, không ẩn (khác với bài viết). */
export async function baoCaoBinhLuan(commentId: string, lyDo: string): Promise<KQ> {
  const nd = await batBuocDangNhap();
  if (laTam(commentId)) return { loi: "cho_dong_bo" };
  await xepHang(nd.id, "bao_cao", { loai_noi_dung: "comment", content_id: commentId, ly_do: lyDo.slice(0, 200) });
  return {};
}

/* ---------- sửa bài --------------------------------------------------------- */

export async function suaBai(postId: string, noiDung: string): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const text = noiDung.trim().slice(0, 5000);
  if (!text) return { loi: "post_content_required" };
  if (TU_CAM.test(text)) return { loi: "unsafe_community_content" };
  const bai = await docMot("community_posts", postId);
  if (!bai || bai.author_id !== nd.id) return { loi: "not_authorized" };
  await xepHang(nd.id, "sua_bai", { post_id: postId, noi_dung: text }, { ghi: [{ bang: "community_posts", khoa: postId, chu: nd.id, du_lieu: { ...bai, text } }] });
  lamMoi();
  return {};
}

/* ---------- đăng bài đủ loại (create.tsx) ------------------------------------ */

/** Bài chữ / tiến trình / bài tập, có thể gắn giai đoạn — như màn Tạo bài
 * viết của app. Ảnh/video cần tải lên Storage nên web không đăng được. */
export async function dangBaiDayDu(input: { noiDung: string; loai: "text" | "progress" | "exercise"; ganGiaiDoan: boolean; ten?: string }): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const text = input.noiDung.trim().slice(0, 3000);
  if (TU_CAM.test(text)) return { loi: "unsafe_community_content" };
  const hs = await layHoSo(nd.id);

  // Chưa có tên thì hỏi một lần (create.tsx): lưu tên TRƯỚC khi đăng, vì
  // trigger set_author_info chép tên lúc chèn bài. Hàng đợi chạy theo thứ tự.
  let tenHien = String(hs?.full_name ?? "").trim();
  if (!tenHien) {
    const ten = (input.ten ?? "").trim();
    if (ten.length < 2) return { loi: "name_required" };
    await suaHoSo({ full_name: ten });
    tenHien = ten.slice(0, 80);
  }

  const ac = await layAnhChup(nd.id);
  const anhChup: AnhChup | null = ac && (input.loai === "progress" || input.loai === "exercise") ? ac.anhChup : null;
  const ngayMoc = input.ganGiaiDoan && ac?.giaiDoan ? ac.ngaySo : null;
  const giaiDoanMoc = input.ganGiaiDoan && ac?.giaiDoan ? ac.giaiDoan : null;
  if (input.loai !== "text" && !anhChup) return { loi: "no_program" };
  if (input.loai === "text" && !text) return { loi: "post_content_required" };

  const id = crypto.randomUUID();
  await xepHang(
    nd.id,
    "dang_bai",
    { id, noi_dung: text, loai_bai: input.loai, day_milestone: ngayMoc, phase_milestone: giaiDoanMoc, progress_snapshot: anhChup },
    {
      tam: {
        bang: "community_posts",
        khoa: id,
        chu: nd.id,
        du_lieu: {
          id,
          author_id: nd.id,
          author_name: tenHien || "Ẩn danh",
          author_avatar_url: hs?.avatar_url ?? null,
          text,
          tag: "story",
          post_type: input.loai,
          day_milestone: ngayMoc,
          phase_milestone: giaiDoanMoc,
          progress_snapshot: anhChup,
          // Bài của khách luôn chờ duyệt, trừ tài khoản review.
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
  lamMoi();
  return { id };
}

/* ---------- điểm danh (CheckInSheet) --------------------------------------- */

export async function layDiemDanh(): Promise<{ daDiemDanh: boolean; ngay: number | null; tamTrang: string | null; chiaSe: boolean }> {
  const nd = await batBuocDangNhap();
  const [c, xa] = await Promise.all([diemDanhHomNay(nd.id), ngayXongXaNhat(nd.id)]);
  return { daDiemDanh: !!c, ngay: c?.day_number ?? xa, tamTrang: c?.mood ?? null, chiaSe: !!c?.shared };
}

export async function diemDanh(tamTrang: string, chiaSe: boolean): Promise<KQ> {
  const nd = await batBuocDangNhap();
  if (!["easy", "normal", "hard"].includes(tamTrang)) return { loi: "invalid_mood" };
  const [cu, xa] = await Promise.all([diemDanhHomNay(nd.id), ngayXongXaNhat(nd.id)]);
  const du_lieu = {
    ...(cu ?? { user_id: nd.id, check_in_date: ngayDiemDanh(), created_at: new Date().toISOString() }),
    mood: tamTrang,
    shared: chiaSe,
    day_number: cu?.day_number ?? xa,
    updated_at: new Date().toISOString(),
  };
  await xepHang(
    nd.id,
    "check_in",
    { tam_trang: tamTrang, chia_se: chiaSe },
    cu ? { ghi: [{ bang: "daily_check_ins", khoa: String(cu.id), chu: nd.id, du_lieu }] } : { tam: { bang: "daily_check_ins", khoa: `tam:${crypto.randomUUID()}`, chu: nd.id, du_lieu } },
  );
  lamMoi();
  return {};
}

/* ---------- thử thách -------------------------------------------------------- */

export async function thamGiaThuThach(challengeId: string): Promise<KQ> {
  const nd = await batBuocDangNhap();
  const c = await docMot("challenges", challengeId);
  if (!c || c.active !== true) return { loi: "challenge_not_found" };
  const da = (await docTheoNhom("challenge_participants", challengeId)).some((p) => p.user_id === nd.id);
  if (da) return {};
  await xepHang(nd.id, "tham_gia_thu_thach", { challenge_id: challengeId }, {
    tam: {
      bang: "challenge_participants",
      khoa: `tam:${crypto.randomUUID()}`,
      chu: nd.id,
      nhom: challengeId,
      du_lieu: { challenge_id: challengeId, user_id: nd.id, joined_at: new Date().toISOString(), completed_at: null },
    },
  });
  lamMoi();
  return {};
}

/* ---------- tải thêm bảng tin --------------------------------------------- */

export async function taiThemBai(tu: number, so = 20): Promise<{ bai: Bai[]; camXuc: Record<string, string>; luu: string[]; het: boolean }> {
  const nd = await batBuocDangNhap();
  const [bt, tt] = await Promise.all([layBangTin(nd.id), layThiTruong(nd.id)]);
  const phan = bt.bai.slice(tu, tu + so);
  return {
    bai: phan.map((b) => chuyenBai(b, tt)),
    camXuc: Object.fromEntries(phan.filter((b) => bt.camXucCuaToi.has(b.id)).map((b) => [b.id, bt.camXucCuaToi.get(b.id)!])),
    luu: phan.filter((b) => bt.daLuu.has(b.id)).map((b) => String(b.id)),
    het: tu + so >= bt.bai.length,
  };
}
