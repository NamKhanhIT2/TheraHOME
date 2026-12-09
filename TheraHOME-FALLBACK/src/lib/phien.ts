import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./d1";
import { ngauNhien, sha256 } from "./bao-mat";

/* Phiên đăng nhập của web, giữ hoàn toàn trên Cloudflare.
 *
 * Cookie chỉ mang một chuỗi ngẫu nhiên; D1 lưu bản băm SHA-256 của nó, nên
 * lộ bảng `phien` cũng không ai dùng lại được phiên. Hạn 90 ngày, tự gia hạn
 * khi còn dưới 30 ngày — gia hạn là một lần ghi D1, nên không làm mỗi lượt mở
 * trang (giới hạn miễn phí là 100.000 dòng ghi/ngày). (09/12/2026)
 */

export const TEN_COOKIE = "th_phien";
const HAN_MS = 90 * 86_400_000;
const GIA_HAN_KHI_CON_MS = 30 * 86_400_000;

export type NguoiDung = {
  id: string;
  email: string | null;
  ten: string | null;
  loai: string | null;
};

export async function taoPhien(userId: string, thietBi: string | null) {
  const token = ngauNhien(32);
  const bayGio = Date.now();
  await (await db())
    .prepare("INSERT INTO phien (ma_bam, user_id, tao_luc, het_han, thiet_bi) VALUES (?,?,?,?,?)")
    .bind(await sha256(token), userId, new Date(bayGio).toISOString(), bayGio + HAN_MS, thietBi?.slice(0, 200) ?? null)
    .run();
  (await cookies()).set(TEN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    // Cookie sống lâu hơn phiên: trang chỉ đọc cookie, không ghi lại được
    // (Server Component không đặt cookie), nên hạn thật nằm ở `het_han`
    // trong D1 và cookie chỉ cần không chết trước nó.
    maxAge: 400 * 86_400,
  });
}

export async function xoaPhien() {
  const kho = await cookies();
  const token = kho.get(TEN_COOKIE)?.value;
  if (token) await (await db()).prepare("DELETE FROM phien WHERE ma_bam = ?").bind(await sha256(token)).run();
  kho.delete(TEN_COOKIE);
}

/** Giống cổng trong app (app/_layout.tsx): khoá, xoá hoặc hết hạn thì không
 * vào được — trừ tài khoản App Review, thứ không bao giờ bị chặn. */
export function taiKhoanBiChan(t: { loai: string | null; bi_khoa: number; het_han: string | null }) {
  if (t.loai === "review") return false;
  return t.bi_khoa === 1 || (!!t.het_han && Date.parse(t.het_han) < Date.now());
}

/** Người đang đăng nhập, hoặc null. Gọi nhiều lần trong một request chỉ đọc D1 một lần. */
export const layNguoiDung = cache(async (): Promise<NguoiDung | null> => {
  const token = (await cookies()).get(TEN_COOKIE)?.value;
  if (!token) return null;
  const maBam = await sha256(token);
  const d = await db();
  const r = await d
    .prepare(
      `SELECT p.het_han, t.id, t.email, t.ten, t.loai, t.bi_khoa, t.het_han AS tk_het_han
         FROM phien p JOIN tai_khoan t ON t.id = p.user_id
        WHERE p.ma_bam = ?`,
    )
    .bind(maBam)
    .first<{ het_han: number; id: string; email: string | null; ten: string | null; loai: string | null; bi_khoa: number; tk_het_han: string | null }>();
  if (!r || r.het_han < Date.now()) return null;
  // Tài khoản bị khoá/hết hạn sau khi đã đăng nhập: phiên chết theo.
  if (taiKhoanBiChan({ loai: r.loai, bi_khoa: r.bi_khoa, het_han: r.tk_het_han })) return null;
  if (r.het_han - Date.now() < GIA_HAN_KHI_CON_MS) {
    await d.prepare("UPDATE phien SET het_han = ? WHERE ma_bam = ?").bind(Date.now() + HAN_MS, maBam).run();
  }
  return { id: r.id, email: r.email, ten: r.ten, loai: r.loai };
});

/** Dùng ở đầu mọi trang cần đăng nhập. */
export async function batBuocDangNhap(): Promise<NguoiDung> {
  const nd = await layNguoiDung();
  if (!nd) redirect("/dang-nhap");
  return nd;
}
