import "server-only";

/* Mật mã dùng chung, chỉ bằng WebCrypto có sẵn trong Workers — không thêm
 * thư viện nào, và quan trọng hơn: không cần Supabase. (09/12/2026)
 *
 * Vì sao PBKDF2 mà không phải bcrypt như Supabase:
 *   bcrypt viết bằng JS tốn ~80 ms CPU mỗi lần kiểm tra, gói Workers miễn phí
 *   chỉ cho 10 ms CPU một request. PBKDF2 chạy trong mã gốc của workerd
 *   (crypto.subtle) nên rẻ hơn nhiều. workerd cũng chặn trên ở 100.000 vòng,
 *   nên con số dưới đây không thể tăng thêm.
 */

const VONG_PBKDF2 = 100_000;

const enc = new TextEncoder();

export function base64url(bytes: ArrayBuffer | Uint8Array): string {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const b of u8) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function tuBase64url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function ngauNhien(soByte = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(soByte)));
}

export async function sha256(s: string): Promise<string> {
  return base64url(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}

async function pbkdf2(matKhau: string, muoi: Uint8Array, vong: number): Promise<Uint8Array> {
  const khoa = await crypto.subtle.importKey("raw", enc.encode(matKhau), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: muoi as BufferSource, iterations: vong }, khoa, 256);
  return new Uint8Array(bits);
}

/** Dạng lưu: `pbkdf2$<vòng>$<muối>$<băm>`. */
export async function bamMatKhau(matKhau: string): Promise<string> {
  const muoi = crypto.getRandomValues(new Uint8Array(16));
  const bam = await pbkdf2(matKhau, muoi, VONG_PBKDF2);
  return `pbkdf2$${VONG_PBKDF2}$${base64url(muoi)}$${base64url(bam)}`;
}

export async function kiemMatKhau(matKhau: string, daLuu: string): Promise<boolean> {
  const [loai, vongStr, muoiStr, bamStr] = daLuu.split("$");
  if (loai !== "pbkdf2" || !vongStr || !muoiStr || !bamStr) return false;
  const bam = await pbkdf2(matKhau, tuBase64url(muoiStr), Number(vongStr));
  return bangNhauThoiGianHang(bam, tuBase64url(bamStr));
}

/** So sánh không lộ thời gian: không thoát sớm ở byte khác đầu tiên. */
export function bangNhauThoiGianHang(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let khac = 0;
  for (let i = 0; i < a.length; i++) khac |= a[i] ^ b[i];
  return khac === 0;
}

/* Mã hoá hai chiều cho mật khẩu của tài khoản đăng ký trên web lúc chưa có
 * trên Supabase (db/schema-tai-khoan.sql → tai_khoan_cho). AES-256-GCM, khoá
 * là secret KHOA_MAT_KHAU_CHO (32 byte, base64url) có trên cả worker web lẫn
 * worker đồng bộ. Dạng lưu: `gcm1$<iv>$<bản mã>`. Cron giải ra đúng một lần
 * để gửi cho Supabase Auth rồi xoá. Cùng thuật toán: cron/ma-hoa.js. */
async function khoaGcm(khoaB64: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", tuBase64url(khoaB64) as BufferSource, "AES-GCM", false, ["encrypt"]);
}

export async function maHoa(banRo: string, khoaB64: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ma = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await khoaGcm(khoaB64), enc.encode(banRo));
  return `gcm1$${base64url(iv)}$${base64url(ma)}`;
}
