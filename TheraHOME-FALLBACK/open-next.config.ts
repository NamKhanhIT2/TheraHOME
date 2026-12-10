import { defineCloudflareConfig } from "@opennextjs/cloudflare";

/* Không khai báo cache nào, giống CRM.
 *
 * App này chỉ đọc D1 và render — dữ liệu đã nằm sẵn ở edge nên không cần
 * incrementalCache trên R2/KV. Mỗi request một lần đọc D1, rẻ và luôn đúng.
 */
export default defineCloudflareConfig({
  // Nạp sẵn code mọi trang lúc khởi động isolate (worker.ts import tĩnh
  // handler.mjs), thay vì lúc trang được mở lần đầu — việc đó từng làm request
  // đầu mỗi trang tốn 150–400 ms CPU, gói miễn phí tính 10 ms.
  routePreloadingBehavior: "onStart",
});
