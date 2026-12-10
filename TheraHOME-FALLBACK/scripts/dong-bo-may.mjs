/**
 * Chạy đồng bộ hai chiều từ máy Mac vào D1 LOCAL — để phát triển, và để nạp
 * lần đầu. Dùng đúng mã của worker hẹn giờ (cron/dong-bo-hai-chieu.js).
 *
 *   npm run dong-bo:may              # đẩy + kéo đến hết
 *   npm run dong-bo:may -- --nap-lai # xếp lại MỌI dòng của 35 bảng vào nhật
 *                                    # ký Supabase rồi kéo hết (lần đầu)
 * (09/12/2026)
 */
import { getPlatformProxy } from "wrangler";
import { dongBoHaiChieu } from "../cron/dong-bo-hai-chieu.js";

const { env: cf, dispose } = await getPlatformProxy({ configPath: "wrangler.jsonc" });
const env = {
  DB: cf.DB,
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  KHOA_MAT_KHAU_CHO: process.env.KHOA_MAT_KHAU_CHO,
};
if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Thiếu SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY trong .env.local");
const h = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json" };

try {
  if (process.argv.includes("--nap-lai")) {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/web_cau_hinh_bang?select=bang`, { headers: h });
    if (!res.ok) throw new Error(`Đọc cấu hình: ${res.status} ${await res.text()}`);
    let tong = 0;
    for (const { bang } of await res.json()) {
      const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/web_nap_lai`, { method: "POST", headers: h, body: JSON.stringify({ p_bang: bang }) });
      if (!r.ok) throw new Error(`web_nap_lai ${bang}: ${r.status} ${await r.text()}`);
      const n = await r.json();
      tong += n;
      console.log(`  ${bang}: ${n}`);
    }
    console.log(`Đã xếp ${tong} dòng vào nhật ký.`);
  }
  for (;;) {
    const k = await dongBoHaiChieu(env, { soTrang: 20 });
    console.log(JSON.stringify(k));
    if (!k.da_keo) break;
  }
} finally {
  await dispose();
}
