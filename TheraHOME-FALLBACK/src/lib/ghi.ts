import "server-only";
import { db } from "./d1";

/* Ghi từ web: một mẻ D1 gồm (1) sửa lạc quan bản sao để khách thấy ngay và
 * (2) một dòng hàng đợi chờ worker đồng bộ đẩy về Supabase qua web_ghi_ho.
 * Cả hai trong một batch = một transaction: không bao giờ có cái này mà
 * thiếu cái kia. (09/12/2026) */

export type DongTam = { bang: string; khoa: string; chu?: string | null; nhom?: string | null; du_lieu: Record<string, unknown> };

export async function xepHang(
  uid: string,
  loai: string,
  duLieu: Record<string, unknown>,
  lacQuan: { ghi?: DongTam[]; xoa?: { bang: string; khoa: string }[]; tam?: DongTam } = {},
  gopVoi?: (cu: Record<string, unknown>) => boolean,
) {
  const d = await db();
  const cau = [];
  for (const g of [...(lacQuan.ghi ?? []), ...(lacQuan.tam ? [lacQuan.tam] : [])]) {
    cau.push(
      d
        .prepare(
          "INSERT INTO ban_sao (bang, khoa, chu, nhom, du_lieu) VALUES (?,?,?,?,?) ON CONFLICT(bang, khoa) DO UPDATE SET chu = excluded.chu, nhom = excluded.nhom, du_lieu = excluded.du_lieu " +
            "WHERE ban_sao.du_lieu IS NOT excluded.du_lieu OR ban_sao.chu IS NOT excluded.chu OR ban_sao.nhom IS NOT excluded.nhom",
        )
        .bind(g.bang, g.khoa, g.chu ?? null, g.nhom ?? null, JSON.stringify(g.du_lieu)),
    );
  }
  for (const x of lacQuan.xoa ?? []) cau.push(d.prepare("DELETE FROM ban_sao WHERE bang = ? AND khoa = ?").bind(x.bang, x.khoa));

  // Lệnh lặp lại liên tục (xem video mỗi phút, bấm nước nhiều lần): gộp vào
  // dòng đang chờ thay vì thêm dòng mới, để hàng đợi không phình.
  let daGop = false;
  if (gopVoi) {
    const cho = await d
      .prepare("SELECT ma, du_lieu FROM hang_doi_ghi WHERE trang_thai = 0 AND user_id = ? AND loai = ? ORDER BY ma DESC LIMIT 20")
      .bind(uid, loai)
      .all<{ ma: number; du_lieu: string }>();
    const trung = (cho.results ?? []).find((h) => gopVoi(JSON.parse(h.du_lieu)));
    if (trung) {
      cau.push(d.prepare("UPDATE hang_doi_ghi SET du_lieu = ? WHERE ma = ?").bind(JSON.stringify(duLieu), trung.ma));
      daGop = true;
    }
  }
  if (!daGop) {
    cau.push(
      d
        .prepare("INSERT INTO hang_doi_ghi (user_id, loai, du_lieu, khoa_tam, tao_luc) VALUES (?,?,?,?,?)")
        .bind(uid, loai, JSON.stringify(duLieu), lacQuan.tam ? `${lacQuan.tam.bang}|${lacQuan.tam.khoa}` : null, Date.now()),
    );
  }
  await d.batch(cau);
}
