import "server-only";
import { db } from "@/lib/d1";

/* Chống dò mật khẩu / spam đăng ký: tối đa 8 lần trong 15 phút cho mỗi khoá. */
const SO_LAN_SAI_TOI_DA = 8;
const CUA_SO_SAI_MS = 15 * 60_000;

export async function vuotGioiHan(khoa: string): Promise<boolean> {
  const r = await (await db())
    .prepare("SELECT so_lan, tu_luc FROM thu_sai WHERE khoa = ?")
    .bind(khoa)
    .first<{ so_lan: number; tu_luc: number }>();
  return !!r && r.tu_luc > Date.now() - CUA_SO_SAI_MS && r.so_lan >= SO_LAN_SAI_TOI_DA;
}

export async function ghiLanSai(khoa: string) {
  const bayGio = Date.now();
  await (await db())
    .prepare(
      `INSERT INTO thu_sai (khoa, so_lan, tu_luc) VALUES (?, 1, ?)
       ON CONFLICT(khoa) DO UPDATE SET
         so_lan = CASE WHEN tu_luc < ? THEN 1 ELSE so_lan + 1 END,
         tu_luc = CASE WHEN tu_luc < ? THEN excluded.tu_luc ELSE tu_luc END`,
    )
    .bind(khoa, bayGio, bayGio - CUA_SO_SAI_MS, bayGio - CUA_SO_SAI_MS)
    .run();
}

export async function xoaLanSai(khoa: string) {
  await (await db()).prepare("DELETE FROM thu_sai WHERE khoa = ?").bind(khoa).run();
}

