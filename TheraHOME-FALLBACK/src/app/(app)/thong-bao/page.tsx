import type { Metadata } from "next";
import { batBuocDangNhap } from "@/lib/phien";
import { layThongBao } from "@/lib/du-lieu";
import { db } from "@/lib/d1";
import { HopThu, type ThongBao } from "@/components/ho-so/HopThu";
import { laVideo } from "@/components/cong-dong/chung";

export const metadata: Metadata = { title: "Thông báo · TheraHOME" };

/* Hộp thông báo. Dịch từ TheraHOME-APP/app/notifications.tsx.
 * ?pham-vi=cong-dong (= scope=community của app) → tông tím, chỉ các loại của
 * Cộng đồng. layThongBao đã giữ đúng 7 ngày như NOTIFICATION_RETENTION_MS.
 * Số ngày (program_days) và ảnh bài (community_posts.image_url) đọc trong
 * MỘT câu cho cả trang. (09/12/2026) */

const LOAI_CONG_DONG = new Set(["post_reaction", "post_comment", "comment_reply", "comment_reaction", "post_moderation", "blog"]);

export default async function TrangThongBao({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const nd = await batBuocDangNhap();
  const sp = await searchParams;
  const tim = sp["pham-vi"] === "cong-dong" || sp.scope === "community";
  const tatCa = await layThongBao(nd.id);
  const ds = tim ? tatCa.filter((n) => LOAI_CONG_DONG.has(n.type)) : tatCa;

  // Tra số ngày + ảnh bài một lần (D1 tối đa 100 tham số → cắt ở 90).
  const ngayIds = [...new Set(ds.map((n) => n.related_day_id).filter(Boolean))] as string[];
  const baiIds = [...new Set(ds.map((n) => n.related_post_id).filter(Boolean))] as string[];
  const tra = [...ngayIds.map((k) => ["program_days", k]), ...baiIds.map((k) => ["community_posts", k])].slice(0, 90);
  const soNgay = new Map<string, number>();
  const anhBai = new Map<string, string>();
  if (tra.length) {
    const r = await (await db())
      .prepare(
        `SELECT bang, khoa, json_extract(du_lieu,'$.day_number') AS ngay, json_extract(du_lieu,'$.image_url') AS anh FROM ban_sao WHERE ${tra.map(() => "(bang = ? AND khoa = ?)").join(" OR ")}`,
      )
      .bind(...tra.flat())
      .all<{ bang: string; khoa: string; ngay: number | null; anh: string | null }>();
    for (const x of r.results ?? []) {
      if (x.bang === "program_days" && x.ngay != null) soNgay.set(x.khoa, Number(x.ngay));
      if (x.bang === "community_posts" && x.anh && !laVideo(x.anh)) anhBai.set(x.khoa, x.anh);
    }
  }

  const thongBao: ThongBao[] = ds.map((n) => ({
    id: n.id,
    loai: n.type,
    tieuDe: n.title ?? "",
    noiDung: n.body ?? "",
    daDoc: !!n.read,
    luc: n.created_at,
    noiDen: n.destination ?? null,
    tenNguoi: n.actor_name ?? null,
    anhNguoi: n.actor_avatar_url ?? null,
    chinhThuc: !!n.actor_is_official,
    camXuc: n.reaction_type ?? null,
    soNguoi: Array.isArray(n.group_actor_ids) && n.group_actor_ids.length ? n.group_actor_ids.length : 1,
    tenNguoi2: n.second_actor_name ?? null,
    ngayId: n.related_day_id ?? null,
    soNgay: n.related_day_id ? (soNgay.get(n.related_day_id) ?? null) : null,
    sanPham: n.related_product_id ?? null,
    baiId: n.related_post_id ?? null,
    binhLuanId: n.related_comment_id ?? null,
    anhBai: n.related_post_id ? (anhBai.get(n.related_post_id) ?? null) : null,
  }));

  return <HopThu tim={tim} ds={thongBao} />;
}
