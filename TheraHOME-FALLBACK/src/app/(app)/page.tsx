import type { Metadata } from "next";
import { batBuocDangNhap } from "@/lib/phien";
import { layDuLieuHome } from "./_home/lay-du-lieu";
import { HomeV3 } from "./_home/HomeV3";
import { KichHoatTrongApp } from "./_home/KichHoatTrongApp";
import { layLoiKichHoat, laySanPham } from "@/lib/du-lieu";

/* Tab Trang chủ (Home v3) — TheraHOME-APP/app/(tabs)/home.tsx. Máy chủ đọc
 * mọi thứ một lần từ D1, client lo cuộn và các thao tác. (09/12/2026) */

export const metadata: Metadata = { title: "Trang chủ · TheraHOME" };

export default async function TrangChu() {
  const nd = await batBuocDangNhap();
  const d = await layDuLieuHome(nd.id);
  if (!d) {
    const sp = (await laySanPham()).find((p) => p.daXuatBan) ?? null;
    return <KichHoatTrongApp productId={sp?.id ?? null} tenMay={sp?.tenNgan ?? "máy"} loiTruoc={await layLoiKichHoat(nd.id)} />;
  }
  return <HomeV3 d={d} />;
}
