/**
 * Worker hẹn giờ của web app: 15 phút một lần đồng bộ hai chiều Supabase ↔ D1
 * (xem dong-bo-hai-chieu.js). Không có handler `fetch` nên không mở URL công
 * khai nào. (09/12/2026 — thay cho bản chỉ chép nội dung lộ trình mỗi đêm.)
 *
 * Secret:  npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --config cron/wrangler.jsonc
 */
import { dongBoHaiChieu } from "./dong-bo-hai-chieu.js";

const worker = {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      dongBoHaiChieu(env).then(
        (k) => console.log("Đồng bộ:", JSON.stringify(k)),
        (e) => {
          console.error("Đồng bộ lỗi:", e.message);
          throw e;
        },
      ),
    );
  },
};

export default worker;
