/*
 * Lối vào worker, bọc worker do @opennextjs/cloudflare sinh ra.
 *
 * Bản sinh sẵn chỉ `import()` server Next (handler.mjs, ~4 MB) khi request
 * đầu tiên tới, nên mỗi isolate mới bắt request đầu trả 150–400 ms CPU — gói
 * miễn phí tính 10 ms/lượt. Import tĩnh ở đây đẩy việc nạp đó sang lúc khởi
 * động isolate (giới hạn riêng 1 s, không tính vào CPU của request); lần
 * `import()` bên trong lấy lại module đã nạp, gần như không tốn gì.
 * Đo trước/sau: README → "Giới hạn gói miễn phí".
 */
// @ts-ignore -- file sinh lúc `opennextjs-cloudflare build`, lúc `next build` chưa có
import "./.open-next/server-functions/default/handler.mjs";
// @ts-ignore -- file sinh lúc `opennextjs-cloudflare build`, lúc `next build` chưa có
import openNext from "./.open-next/worker.js";

export default {
  fetch: (req: Request, env: CloudflareEnv, ctx: ExecutionContext) => openNext.fetch(req, env, ctx),
};
