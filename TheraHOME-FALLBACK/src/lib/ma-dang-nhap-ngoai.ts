import "server-only";
import { tuBase64url } from "./bao-mat";

/* Kiểm tra ID token của Google và Apple ngay trên Worker.
 *
 * Cả hai ký token bằng RS256 và công bố khoá công khai (JWKS). Worker tự kiểm
 * chữ ký, hạn dùng, người phát hành và audience — không gọi Supabase, không
 * gọi Google/Apple để "hỏi token có thật không". Chỉ tải bộ khoá, và giữ nó
 * trong bộ nhớ isolate một giờ. (09/12/2026)
 */

type Jwk = JsonWebKey & { kid: string };

const NGUON = {
  google: {
    jwks: "https://www.googleapis.com/oauth2/v3/certs",
    iss: ["https://accounts.google.com", "accounts.google.com"],
  },
  apple: {
    jwks: "https://appleid.apple.com/auth/keys",
    iss: ["https://appleid.apple.com"],
  },
} as const;

export type NhaCungCap = keyof typeof NGUON;

const boNhoKhoa = new Map<NhaCungCap, { het: number; khoa: Jwk[] }>();

async function layKhoa(ncc: NhaCungCap, epTaiLai = false): Promise<Jwk[]> {
  const co = boNhoKhoa.get(ncc);
  if (co && co.het > Date.now() && !epTaiLai) return co.khoa;
  const res = await fetch(NGUON[ncc].jwks);
  if (!res.ok) throw new Error(`Không tải được khoá ${ncc}: ${res.status}`);
  const { keys } = (await res.json()) as { keys: Jwk[] };
  boNhoKhoa.set(ncc, { het: Date.now() + 3_600_000, khoa: keys });
  return keys;
}

export type ThongTinToken = {
  sub: string;
  email: string | null;
  emailDaXacMinh: boolean;
  ten: string | null;
};

export async function kiemTokenNgoai(ncc: NhaCungCap, token: string, audiences: string[]): Promise<ThongTinToken> {
  const phan = token.split(".");
  if (phan.length !== 3) throw new Error("Token sai dạng");
  const dec = new TextDecoder();
  const header = JSON.parse(dec.decode(tuBase64url(phan[0]))) as { alg: string; kid: string };
  const payload = JSON.parse(dec.decode(tuBase64url(phan[1]))) as Record<string, unknown>;
  if (header.alg !== "RS256") throw new Error("Thuật toán không hợp lệ");

  let jwk = (await layKhoa(ncc)).find((k) => k.kid === header.kid);
  // Google/Apple xoay khoá; kid lạ thì tải lại một lần trước khi từ chối.
  if (!jwk) jwk = (await layKhoa(ncc, true)).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("Không có khoá khớp kid");

  const khoa = await crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const dung = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    khoa,
    tuBase64url(phan[2]) as BufferSource,
    new TextEncoder().encode(`${phan[0]}.${phan[1]}`),
  );
  if (!dung) throw new Error("Chữ ký sai");

  const bayGio = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp < bayGio - 60) throw new Error("Token hết hạn");
  if (!(NGUON[ncc].iss as readonly string[]).includes(String(payload.iss))) throw new Error("Sai người phát hành");
  const aud = Array.isArray(payload.aud) ? payload.aud.map(String) : [String(payload.aud)];
  if (!aud.some((a) => audiences.includes(a))) throw new Error("Sai audience");
  if (typeof payload.sub !== "string" || !payload.sub) throw new Error("Thiếu sub");

  const xacMinh = payload.email_verified;
  return {
    sub: payload.sub,
    email: typeof payload.email === "string" ? payload.email.toLowerCase() : null,
    // Apple gửi "true" dạng chuỗi, Google gửi boolean.
    emailDaXacMinh: xacMinh === true || xacMinh === "true",
    ten: typeof payload.name === "string" ? payload.name : null,
  };
}
