"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** App tính "hôm nay" theo giờ máy. Máy chủ không biết giờ máy khách, nên
 * trình duyệt ghi múi giờ của nó vào cookie `tz` (du-lieu.ts đọc); lần đầu
 * khác giá trị cũ thì tải lại dữ liệu một lần. (09/12/2026) */
export function DatMuiGio() {
  const router = useRouter();
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const cu = document.cookie.match(/(?:^|; )tz=([^;]*)/)?.[1];
    if (tz && decodeURIComponent(cu ?? "") !== tz) {
      document.cookie = `tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
      router.refresh();
    }
  }, [router]);
  return null;
}
