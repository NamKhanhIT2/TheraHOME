import "server-only";
import { cookies } from "next/headers";
import { chonChuongTrinh, layTienDo } from "@/lib/du-lieu";
import type { AnhChup } from "@/components/cong-dong/chung";

/* ---------- ảnh chụp tiến trình cho màn Tạo bài viết --------------------- */

/** Lộ trình đang chọn (cookie `san_pham` như tab Lộ trình) và thẻ tiến trình
 * của nó, đúng công thức snapshot trong app/community/create.tsx:
 * ngày hiện tại, tổng ngày mở được, số ngày đã xong, chuỗi, điểm đau đầu/cuối.
 * `giaiDoan` = tên giai đoạn của ngày hôm nay (phase_milestone). */
export async function layAnhChup(uid: string): Promise<{ anhChup: AnhChup; ngaySo: number; giaiDoan: string | null } | null> {
  const daChon = (await cookies()).get("san_pham")?.value ?? null;
  const ct = await chonChuongTrinh(uid, daChon);
  if (!ct) return null;
  const td = await layTienDo(uid, ct);
  const dau = td.ngay.filter((n) => n.diemDau != null);
  return {
    anhChup: {
      productName: ct.sanPham.ten,
      dayNumber: td.ngaySo,
      totalDays: td.tongNgayTruyCap,
      daysCompleted: td.soBuoiXong,
      streak: ct.chuoi,
      painBefore: dau.length ? dau[0].diemDau : null,
      painAfter: dau.length ? dau[dau.length - 1].diemDau : null,
    },
    ngaySo: td.ngaySo,
    giaiDoan: td.giaiDoan.find((g) => g.id === td.homNay?.giaiDoanId)?.ten ?? null,
  };
}
