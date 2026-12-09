"use server";

import { revalidatePath } from "next/cache";
import { batBuocDangNhap } from "@/lib/phien";
import { docMot } from "@/lib/du-lieu";
import { xepHang } from "@/lib/ghi";

/* Đánh dấu MỘT thông báo đã đọc (useMarkNotificationRead của app). "Đọc tất
 * cả" dùng docHetThongBao chung trong @/app/hanh-dong. Lệnh web_ghi_ho
 * doc_thong_bao nhận { tat_ca, ids }. (09/12/2026) */
export async function docMotThongBao(id: string): Promise<{ loi?: string }> {
  const nd = await batBuocDangNhap();
  const n = await docMot("notifications", id);
  if (!n || n.user_id !== nd.id) return { loi: "not_found" };
  if (n.read) return {};
  await xepHang(nd.id, "doc_thong_bao", { tat_ca: false, ids: [id] }, { ghi: [{ bang: "notifications", khoa: id, chu: nd.id, du_lieu: { ...n, read: true } }] });
  revalidatePath("/", "layout");
  return {};
}
