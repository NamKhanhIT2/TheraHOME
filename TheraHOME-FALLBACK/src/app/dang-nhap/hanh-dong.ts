"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, layEnv } from "@/lib/d1";
import { bamMatKhau, kiemMatKhau, sha256 } from "@/lib/bao-mat";
import { kiemTokenNgoai, type NhaCungCap } from "@/lib/ma-dang-nhap-ngoai";
import { taiKhoanBiChan, taoPhien, xoaPhien } from "@/lib/phien";

/* Đăng nhập web — chạy hoàn toàn trên Cloudflare.
 *
 * Google / Apple: Worker tự kiểm ID token bằng khoá công khai của họ, rồi tìm
 * tài khoản trong bảng `tai_khoan` (chép từ Supabase mỗi đêm). Không gọi
 * Supabase lần nào.
 *
 * Email + mật khẩu: Supabase giữ mật khẩu dạng bcrypt, thứ mà Worker miễn phí
 * không đủ CPU để kiểm. Nên lần ĐẦU một người đăng nhập web, Worker hỏi
 * Supabase một lần duy nhất "mật khẩu này đúng không"; đúng thì lưu bản băm
 * PBKDF2 của riêng web vào D1. Từ lần sau Worker tự kiểm, Supabase không còn
 * liên quan — kể cả khi Supabase bị khoá. Cái giá: một request Supabase cho
 * mỗi khách, một lần trong đời (và một lần nữa nếu họ đổi mật khẩu trong app).
 * (09/12/2026)
 */

export type KetQua = { loi?: string } | undefined;

const LOI = {
  sai: "Email/tên đăng nhập hoặc mật khẩu chưa đúng.",
  khoa: "Tài khoản này đã bị khoá. Bạn hãy liên hệ TheraHOME để được hỗ trợ.",
  chuaXacNhan: "Tài khoản chưa xác nhận email. Bạn hãy mở app TheraHOME để nhập mã xác nhận.",
  quaNhieu: "Bạn đã thử quá nhiều lần. Hãy đợi 15 phút rồi thử lại.",
  khongCoTaiKhoan: "Chưa có tài khoản TheraHOME nào gắn với tài khoản này. Bạn hãy đăng ký trong app TheraHOME trước.",
  mayChuBan: "Chưa kiểm được mật khẩu lúc này. Bạn hãy thử đăng nhập bằng Google/Apple, hoặc thử lại sau ít phút.",
  loiChung: "Đăng nhập chưa được. Bạn hãy thử lại.",
};

const SO_LAN_SAI_TOI_DA = 8;
const CUA_SO_SAI_MS = 15 * 60_000;

type TaiKhoan = { id: string; email: string | null; loai: string | null; bi_khoa: number; het_han: string | null };

const biKhoa = (tk: TaiKhoan) => taiKhoanBiChan(tk);
const COT_TK = "id, email, loai, bi_khoa, het_han";

async function thietBi() {
  return (await headers()).get("user-agent");
}

/* ---------- chống dò mật khẩu ---------------------------------------- */

async function vuotGioiHan(khoa: string): Promise<boolean> {
  const r = await (await db())
    .prepare("SELECT so_lan, tu_luc FROM thu_sai WHERE khoa = ?")
    .bind(khoa)
    .first<{ so_lan: number; tu_luc: number }>();
  return !!r && r.tu_luc > Date.now() - CUA_SO_SAI_MS && r.so_lan >= SO_LAN_SAI_TOI_DA;
}

async function ghiLanSai(khoa: string) {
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

async function xoaLanSai(khoa: string) {
  await (await db()).prepare("DELETE FROM thu_sai WHERE khoa = ?").bind(khoa).run();
}

/* ---------- hỏi Supabase một lần ------------------------------------- */

type KetQuaSupabase =
  | { ok: true; userId: string; email: string }
  | { ok: false; ly_do: "sai" | "chuaXacNhan" | "khoa" | "mayChuBan" };

async function hoiSupabase(email: string, matKhau: string): Promise<KetQuaSupabase> {
  const env = await layEnv();
  const url = env.SUPABASE_URL ?? process.env.SUPABASE_URL;
  const anon = env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
  if (!url || !anon) return { ok: false, ly_do: "mayChuBan" };
  try {
    const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: anon, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: matKhau }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const j = (await res.json()) as { user?: { id?: string; email?: string } };
      if (!j.user?.id) return { ok: false, ly_do: "mayChuBan" };
      return { ok: true, userId: j.user.id, email: (j.user.email ?? email).toLowerCase() };
    }
    const j = (await res.json().catch(() => ({}))) as { error_code?: string; code?: string; msg?: string };
    const ma = `${j.error_code ?? j.code ?? ""} ${j.msg ?? ""}`.toLowerCase();
    if (ma.includes("email_not_confirmed") || ma.includes("not confirmed")) return { ok: false, ly_do: "chuaXacNhan" };
    if (ma.includes("banned")) return { ok: false, ly_do: "khoa" };
    if (res.status === 400) return { ok: false, ly_do: "sai" };
    return { ok: false, ly_do: "mayChuBan" };
  } catch {
    return { ok: false, ly_do: "mayChuBan" };
  }
}

/* ---------- các cách đăng nhập --------------------------------------- */

export async function dangNhapMatKhau(_truoc: KetQua, form: FormData): Promise<KetQua> {
  const dinhDanh = String(form.get("dinh_danh") ?? "").trim().toLowerCase();
  const matKhau = String(form.get("mat_khau") ?? "");
  if (!dinhDanh || !matKhau) return { loi: LOI.sai };

  const khoaGioiHan = await sha256(`mk:${dinhDanh}`);
  if (await vuotGioiHan(khoaGioiHan)) return { loi: LOI.quaNhieu };

  const d = await db();
  let tk = await d
    .prepare(`SELECT ${COT_TK} FROM tai_khoan WHERE email_thuong = ?1 OR ten_dang_nhap_thuong = ?1 LIMIT 1`)
    .bind(dinhDanh)
    .first<TaiKhoan>();
  if (tk && biKhoa(tk)) return { loi: LOI.khoa };

  // 1. Đã từng đăng nhập web: tự kiểm, không cần ai khác.
  if (tk) {
    const daLuu = await d.prepare("SELECT bam FROM mat_khau_web WHERE user_id = ?").bind(tk.id).first<{ bam: string }>();
    if (daLuu && (await kiemMatKhau(matKhau, daLuu.bam))) {
      await xoaLanSai(khoaGioiHan);
      await taoPhien(tk.id, await thietBi());
      redirect("/");
    }
  }

  // 2. Lần đầu (hoặc vừa đổi mật khẩu trong app): hỏi Supabase đúng một lần.
  const email = tk?.email ?? (dinhDanh.includes("@") ? dinhDanh : null);
  if (!email) {
    await ghiLanSai(khoaGioiHan);
    return { loi: LOI.sai };
  }
  const kq = await hoiSupabase(email, matKhau);
  if (!kq.ok) {
    if (kq.ly_do === "sai") await ghiLanSai(khoaGioiHan);
    return { loi: LOI[kq.ly_do] };
  }

  if (!tk) {
    // Tài khoản mới tạo trong app sau lần đồng bộ đêm qua.
    await d
      .prepare("INSERT OR IGNORE INTO tai_khoan (id, email, email_thuong) VALUES (?,?,?)")
      .bind(kq.userId, kq.email, kq.email)
      .run();
    tk = { id: kq.userId, email: kq.email, loai: null, bi_khoa: 0, het_han: null };
  }
  await d
    .prepare(
      `INSERT INTO mat_khau_web (user_id, bam, cap_nhat_luc) VALUES (?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET bam = excluded.bam, cap_nhat_luc = excluded.cap_nhat_luc`,
    )
    .bind(kq.userId, await bamMatKhau(matKhau), new Date().toISOString())
    .run();
  await xoaLanSai(khoaGioiHan);
  await taoPhien(kq.userId, await thietBi());
  redirect("/");
}

async function audiences(ncc: NhaCungCap): Promise<string[]> {
  const env = (await layEnv()) as unknown as Record<string, string | undefined>;
  const ten = ncc === "google" ? "GOOGLE_CLIENT_IDS" : "APPLE_CLIENT_IDS";
  return (env[ten] ?? process.env[ten] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function dangNhapNgoai(ncc: NhaCungCap, token: string): Promise<KetQua> {
  if (!token) return { loi: LOI.loiChung };
  const aud = await audiences(ncc);
  if (!aud.length) return { loi: LOI.loiChung };

  let tt;
  try {
    tt = await kiemTokenNgoai(ncc, token, aud);
  } catch {
    return { loi: LOI.loiChung };
  }

  const d = await db();
  const cotSub = ncc === "google" ? "google_sub" : "apple_sub";
  let tk = await d.prepare(`SELECT ${COT_TK} FROM tai_khoan WHERE ${cotSub} = ? LIMIT 1`).bind(tt.sub).first<TaiKhoan>();
  // Khớp theo email chỉ khi nhà cung cấp đã xác minh email đó — nếu không, ai
  // cũng có thể khai email của người khác để chiếm tài khoản.
  if (!tk && tt.email && tt.emailDaXacMinh) {
    tk = await d.prepare(`SELECT ${COT_TK} FROM tai_khoan WHERE email_thuong = ? LIMIT 1`).bind(tt.email).first<TaiKhoan>();
  }
  if (!tk) return { loi: LOI.khongCoTaiKhoan };
  if (biKhoa(tk)) return { loi: LOI.khoa };

  await taoPhien(tk.id, await thietBi());
  redirect("/");
}

export async function dangNhapGoogle(token: string): Promise<KetQua> {
  return dangNhapNgoai("google", token);
}

export async function dangNhapApple(token: string): Promise<KetQua> {
  return dangNhapNgoai("apple", token);
}

export async function dangXuat() {
  await xoaPhien();
  redirect("/dang-nhap");
}
