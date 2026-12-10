"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/d1";
import { sha256 } from "@/lib/bao-mat";
import { taoTaiKhoanWeb } from "@/lib/tai-khoan-moi";
import { ghiLanSai, vuotGioiHan } from "@/lib/gioi-han";
import { taoPhien } from "@/lib/phien";

/* Đăng ký trên web — chạy được cả khi Supabase đang sập. (10/12/2026)
 *
 * Web tự cấp id (uuid) và cho khách dùng ngay: tài khoản nằm trong D1
 * (`tai_khoan`, `mat_khau_web`, bản sao `profiles`), còn `tai_khoan_cho` giữ
 * việc "tạo trên Supabase" cho worker đồng bộ. Worker gọi Auth admin API tạo
 * user với ĐÚNG id này (cron/dong-bo-hai-chieu.js → taoTaiKhoan), nên câu trả
 * lời, ngày tập, bình luận… khách làm trên web trong lúc chờ đều về đúng chủ,
 * và sau đó khách đăng nhập app bằng cùng email + mật khẩu.
 *
 * Khác app: không gửi mã xác nhận email (Supabase là bên gửi thư, mà lúc này
 * có thể đang sập). Tài khoản được tạo với email_confirm = true. Nếu ai đó
 * khai email của người khác, chủ thật vẫn lấy lại được bằng "Quên mật khẩu"
 * trong app — thư đặt lại chỉ tới hộp thư của chủ thật.
 *
 * Luật mật khẩu giống app (src/lib/authAccount.ts): ≥ 8 ký tự, có chữ, số
 * và ký tự đặc biệt.
 */

export type KetQuaDangKy = { loi?: string } | undefined;

const LOI = {
  email: "Email chưa đúng định dạng.",
  matKhau: "Mật khẩu cần ít nhất 8 ký tự, gồm chữ, số và ký tự đặc biệt.",
  khongKhop: "Hai mật khẩu chưa giống nhau.",
  daCo: "Email này đã có tài khoản TheraHOME. Bạn hãy đăng nhập.",
  quaNhieu: "Bạn đã thử quá nhiều lần. Hãy đợi 15 phút rồi thử lại.",
  loiChung: "Chưa tạo được tài khoản. Bạn hãy thử lại sau ít phút.",
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function matKhauHopLe(m: string) {
  return m.length >= 8 && /\p{L}/u.test(m) && /\d/.test(m) && /[^\p{L}\d\s]/u.test(m);
}

export async function dangKy(_truoc: KetQuaDangKy, form: FormData): Promise<KetQuaDangKy> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const matKhau = String(form.get("mat_khau") ?? "");
  const nhapLai = String(form.get("nhap_lai") ?? "");
  if (!EMAIL.test(email) || email.length > 254) return { loi: LOI.email };
  if (!matKhauHopLe(matKhau)) return { loi: LOI.matKhau };
  if (matKhau !== nhapLai) return { loi: LOI.khongKhop };

  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for") ?? "?";
  const khoaGioiHan = await sha256(`dk:${ip}`);
  if (await vuotGioiHan(khoaGioiHan)) return { loi: LOI.quaNhieu };
  await ghiLanSai(khoaGioiHan);

  const d = await db();
  const trung = await d
    .prepare("SELECT 1 FROM tai_khoan WHERE email_thuong = ?1 UNION ALL SELECT 1 FROM tai_khoan_cho WHERE email = ?1 LIMIT 1")
    .bind(email)
    .first();
  if (trung) return { loi: LOI.daCo };

  const id = await taoTaiKhoanWeb(email, matKhau);
  if (!id) return { loi: LOI.loiChung };
  await taoPhien(id, h.get("user-agent"));
  redirect("/bat-dau");
}
