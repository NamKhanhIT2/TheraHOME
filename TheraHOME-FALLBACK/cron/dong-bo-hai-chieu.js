/**
 * Đồng bộ hai chiều Supabase ↔ D1, chạy 15 phút một lần. (09/12/2026)
 *
 *   1. ĐẨY: việc khách làm trên web (hàng đợi `hang_doi_ghi`) → một lần gọi
 *      public.web_ghi_ho. Hàm đó chạy đúng các hàm của app thay cho khách, nên
 *      luật mở ngày, chuỗi ngày, kiểm duyệt bài… giữ nguyên như app.
 *   2. KÉO: public.web_keo trả các dòng đã đổi kể từ mốc lần trước (nhật ký
 *      thay đổi do trigger ghi), ghi đè vào `ban_sao`.
 *
 * Chi phí Supabase: hàng đợi rỗng thì không gọi; mỗi lần chạy kéo 1 request,
 * thêm 1 request cho mỗi trang 500 dòng khi có nhiều thay đổi. Không có gì
 * đổi thì câu trả lời là một mảng rỗng.
 *
 * Gói Workers miễn phí cho 10 ms CPU mỗi lần chạy, nên mỗi lần chỉ xử lý có
 * giới hạn (SO_TRANG_TOI_DA) — còn thì để lần sau.
 *
 * Secret cần có trên Cloudflare:
 *   npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --config cron/wrangler.jsonc
 */

import { giaiMa } from "./ma-hoa.js";

const MOC_KEO = "keo";
const CO_TRANG = 500;
const SO_TRANG_TOI_DA = 3;
const SO_LENH_MOI_LAN = 100;
const THU_LAI_TOI_DA = 8;
// Lỗi tạm thời: để lại hàng đợi, lần sau thử lại.
const LOI_TAM = /rate_limited|timeout|fetch|network|503|502|504|could not serialize|deadlock/i;

function tieuDe(env) {
  const khoa = env.SUPABASE_SERVICE_ROLE_KEY;
  // Khoá kiểu mới (sb_secret_…) chỉ đi trong `apikey`; khoá JWT cũ đi cả hai.
  return khoa.startsWith("sb_")
    ? { apikey: khoa, "Content-Type": "application/json" }
    : { apikey: khoa, Authorization: `Bearer ${khoa}`, "Content-Type": "application/json" };
}

async function goiRpc(env, ham, than) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${ham}`, {
    method: "POST",
    headers: tieuDe(env),
    body: JSON.stringify(than),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`${ham} ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/* ---------- 0. tạo tài khoản đăng ký trên web --------------------------- */

const LOI_TK_TAM = /timeout|fetch|network|rate|50\d|429/i;

/** Tạo trên Supabase Auth những tài khoản khách đăng ký trên web (bảng
 * tai_khoan_cho), với ĐÚNG id web đã cấp, email đã xác nhận, mật khẩu giải
 * mã đúng lúc gửi rồi xoá bản mã. Trigger handle_new_user tạo dòng profiles
 * như mọi tài khoản app. Supabase không trả lời thì để lần sau. (10/12/2026) */
export async function taoTaiKhoan(env) {
  const { results: cho } = await env.DB.prepare(
    "SELECT user_id, email, mat_khau_ma_hoa, ho_so, so_lan_thu FROM tai_khoan_cho WHERE trang_thai = 0 ORDER BY tao_luc LIMIT 20",
  ).all();
  if (!cho.length) return { da_tao: 0 };
  let daTao = 0;
  for (const t of cho) {
    const than = { id: t.user_id, email: t.email, email_confirm: true, user_metadata: JSON.parse(t.ho_so || "{}") };
    if (t.mat_khau_ma_hoa) than.password = await giaiMa(t.mat_khau_ma_hoa, env.KHOA_MAT_KHAU_CHO);
    let ok = false;
    let loi = "";
    try {
      const res = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users`, {
        method: "POST",
        headers: tieuDe(env),
        body: JSON.stringify(than),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) ok = true;
      else loi = `${res.status} ${(await res.text()).slice(0, 300)}`;
    } catch (e) {
      // Supabase sập: dừng cả lượt, giữ nguyên hàng đợi.
      return { da_tao: daTao, loi_tao: String(e.message ?? e) };
    }
    // Lần thử trước đã tạo xong nhưng mất câu trả lời: id đã tồn tại là xong.
    if (!ok && /already|exists|duplicate/i.test(loi)) {
      const kt = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users/${t.user_id}`, {
        headers: tieuDe(env),
      }).catch(() => null);
      if (kt?.ok) ok = true;
    }
    if (ok) {
      daTao++;
      await env.DB.prepare("UPDATE tai_khoan_cho SET trang_thai = 1, mat_khau_ma_hoa = NULL, loi = NULL WHERE user_id = ?").bind(t.user_id).run();
    } else if (LOI_TK_TAM.test(loi) && t.so_lan_thu + 1 < THU_LAI_TOI_DA) {
      await env.DB.prepare("UPDATE tai_khoan_cho SET so_lan_thu = so_lan_thu + 1, loi = ? WHERE user_id = ?").bind(loi, t.user_id).run();
    } else {
      // Hỏng hẳn (thường là email đã có người đăng ký trong app vài phút
      // trước): giữ tài khoản trên web, ghi lỗi để CSKH xử lý tay.
      console.warn("Không tạo được tài khoản", t.user_id, loi);
      await env.DB.prepare("UPDATE tai_khoan_cho SET trang_thai = 2, loi = ? WHERE user_id = ?").bind(loi, t.user_id).run();
    }
  }
  return { da_tao: daTao };
}

/* ---------- 1. đẩy ------------------------------------------------------ */

export async function day(env) {
  const { results: cho } = await env.DB.prepare(
    // Tài khoản đăng ký trên web mà Supabase chưa tạo xong: việc của họ chờ,
    // không tính là thử hỏng (web_ghi_ho sẽ trả account_gone).
    "SELECT ma, user_id, loai, du_lieu, khoa_tam, so_lan_thu FROM hang_doi_ghi WHERE trang_thai = 0 " +
      "AND user_id NOT IN (SELECT user_id FROM tai_khoan_cho WHERE trang_thai <> 1) ORDER BY ma LIMIT ?",
  )
    .bind(SO_LENH_MOI_LAN)
    .all();
  if (!cho.length) return { da_day: 0 };

  const lenh = cho.map((h) => ({ ma: h.ma, user_id: h.user_id, loai: h.loai, du_lieu: JSON.parse(h.du_lieu) }));
  let ketQua;
  try {
    ketQua = await goiRpc(env, "web_ghi_ho", { p_lenh: lenh });
  } catch (e) {
    // Supabase không trả lời (đang bị khoá vì egress chẳng hạn): giữ nguyên
    // hàng đợi. Khách vẫn thấy việc mình làm vì nó đã nằm trong ban_sao.
    console.warn("Đẩy chưa được:", e.message);
    return { da_day: 0, loi: e.message };
  }

  const theoMa = new Map(cho.map((h) => [h.ma, h]));
  const cau = [];
  let ok = 0;
  for (const r of ketQua) {
    const h = theoMa.get(Number(r.ma));
    if (!h) continue;
    const xoaTam = () => {
      if (!h.khoa_tam) return;
      const [bang, ...k] = h.khoa_tam.split("|");
      cau.push(env.DB.prepare("DELETE FROM ban_sao WHERE bang = ? AND khoa = ?").bind(bang, k.join("|")));
    };
    if (r.ok) {
      ok++;
      xoaTam();
      cau.push(env.DB.prepare("UPDATE hang_doi_ghi SET trang_thai = 1, loi = NULL WHERE ma = ?").bind(h.ma));
    } else if (LOI_TAM.test(r.loi ?? "") && h.so_lan_thu + 1 < THU_LAI_TOI_DA) {
      cau.push(env.DB.prepare("UPDATE hang_doi_ghi SET so_lan_thu = so_lan_thu + 1, loi = ? WHERE ma = ?").bind(r.loi, h.ma));
    } else {
      // Hỏng hẳn (ngày chưa mở, nội dung bị chặn…): bỏ dòng tạm, để lần kéo
      // sau đưa D1 về đúng như Supabase.
      xoaTam();
      cau.push(env.DB.prepare("UPDATE hang_doi_ghi SET trang_thai = 2, loi = ? WHERE ma = ?").bind(r.loi ?? "?", h.ma));
    }
  }
  // Hàng đợi đã xong quá 7 ngày thì xoá cho gọn.
  cau.push(env.DB.prepare("DELETE FROM hang_doi_ghi WHERE trang_thai <> 0 AND tao_luc < ?").bind(Date.now() - 7 * 86_400_000));
  await env.DB.batch(cau);
  return { da_day: ok, tong: cho.length };
}

/* ---------- 2. kéo ------------------------------------------------------ */

/** Bảng `tai_khoan` mà trang đăng nhập tra, rút từ dòng profiles vừa kéo. */
function capNhatTaiKhoan(env, h) {
  if (h.o === "D") return env.DB.prepare("DELETE FROM tai_khoan WHERE id = ?").bind(h.k);
  const p = h.d;
  const email = p.email ? String(p.email).toLowerCase() : null;
  return env.DB.prepare(
    `INSERT INTO tai_khoan (id, email, email_thuong, ten_dang_nhap_thuong, ten, loai, bi_khoa, het_han, cap_nhat_luc)
     VALUES (?,?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET email = excluded.email, email_thuong = excluded.email_thuong,
       ten_dang_nhap_thuong = excluded.ten_dang_nhap_thuong, ten = excluded.ten, loai = excluded.loai,
       bi_khoa = excluded.bi_khoa, het_han = excluded.het_han, cap_nhat_luc = excluded.cap_nhat_luc
     WHERE tai_khoan.email IS NOT excluded.email OR tai_khoan.ten_dang_nhap_thuong IS NOT excluded.ten_dang_nhap_thuong
       OR tai_khoan.ten IS NOT excluded.ten OR tai_khoan.loai IS NOT excluded.loai
       OR tai_khoan.bi_khoa IS NOT excluded.bi_khoa OR tai_khoan.het_han IS NOT excluded.het_han`,
  ).bind(
    p.id,
    p.email ?? null,
    email,
    p.username ? String(p.username).toLowerCase() : null,
    p.full_name ?? null,
    p.account_type ?? null,
    p.locked || p.deleted_at ? 1 : 0,
    p.expires_at ?? null,
    new Date().toISOString(),
  );
}

// D1 gói miễn phí cho 100.000 dòng ghi/ngày, mỗi dòng ban_sao tốn 3 (bảng +
// 2 chỉ mục). Dòng không đổi thì không ghi: nạp lại toàn bộ (`web_nap_lai`)
// vào một D1 đã đầy đủ chỉ tốn đúng số dòng thật sự khác — không còn ~78.000.
const BO_QUA_NEU_GIONG =
  "WHERE ban_sao.du_lieu IS NOT excluded.du_lieu OR ban_sao.chu IS NOT excluded.chu OR ban_sao.nhom IS NOT excluded.nhom";

export async function keo(env, soTrangToiDa = SO_TRANG_TOI_DA) {
  const r = await env.DB.prepare("SELECT gia_tri FROM dong_bo_moc WHERE ten = ?").bind(MOC_KEO).first();
  let moc = Number(r?.gia_tri ?? 0);
  let tong = 0;
  for (let trang = 0; trang < soTrangToiDa; trang++) {
    const goi = await goiRpc(env, "web_keo", { p_tu: moc, p_gioi_han: CO_TRANG });
    // Không có gì mới thì không đụng D1 (kể cả mốc): 96 lượt/ngày thành 0.
    if (goi.hang.length === 0 && Number(goi.den) === moc) break;
    const cau = [];
    for (const h of goi.hang) {
      if (h.o === "D") {
        cau.push(env.DB.prepare("DELETE FROM ban_sao WHERE bang = ? AND khoa = ?").bind(h.b, h.k));
      } else {
        cau.push(
          env.DB.prepare(
            "INSERT INTO ban_sao (bang, khoa, chu, nhom, du_lieu) VALUES (?,?,?,?,?) " +
              "ON CONFLICT(bang, khoa) DO UPDATE SET chu = excluded.chu, nhom = excluded.nhom, du_lieu = excluded.du_lieu " +
              BO_QUA_NEU_GIONG,
          ).bind(h.b, h.k, h.c ?? null, h.n ?? null, JSON.stringify(h.d)),
        );
      }
      if (h.b === "profiles") cau.push(capNhatTaiKhoan(env, h));
    }
    moc = Number(goi.den);
    // Mốc ghi cùng mẻ với dữ liệu: hỏng giữa chừng thì cả hai cùng không
    // được ghi, lần sau kéo lại đúng chỗ đó.
    cau.push(
      env.DB.prepare(
        "INSERT INTO dong_bo_moc (ten, gia_tri, luc) VALUES (?,?,?) ON CONFLICT(ten) DO UPDATE SET gia_tri = excluded.gia_tri, luc = excluded.luc",
      ).bind(MOC_KEO, String(moc), new Date().toISOString()),
    );
    await env.DB.batch(cau);
    tong += goi.hang.length;
    if (!goi.con) break;
  }
  return { da_keo: tong, moc };
}

export async function dongBoHaiChieu(env, tuyChon = {}) {
  const ketQuaTao = await taoTaiKhoan(env);
  const ketQuaDay = await day(env);
  const ketQuaKeo = await keo(env, tuyChon.soTrang);
  return { ...ketQuaTao, ...ketQuaDay, ...ketQuaKeo };
}
