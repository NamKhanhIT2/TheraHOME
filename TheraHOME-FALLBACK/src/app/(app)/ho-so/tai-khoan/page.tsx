import type { Metadata } from "next";
import { batBuocDangNhap } from "@/lib/phien";
import { layHoSo } from "@/lib/du-lieu";
import { ThanhQuayLai } from "@/components/cong-dong/ThanhQuayLai";
import { KhungHoSo } from "@/components/ho-so/chung";
import { CaiDatTaiKhoan } from "@/components/ho-so/CaiDatTaiKhoan";

export const metadata: Metadata = { title: "Cài đặt tài khoản · TheraHOME" };

/* Cài đặt tài khoản. Dịch từ TheraHOME-APP/app/profile/account.tsx.
 * (09/12/2026) */
export default async function TrangTaiKhoan() {
  const nd = await batBuocDangNhap();
  const hs = await layHoSo(nd.id);
  const nn = hs?.language === "en" || hs?.language === "ms" ? hs.language : "vi";
  return (
    <KhungHoSo>
      <ThanhQuayLai ve="/ho-so" tieuDe="Cài đặt tài khoản" />
      <CaiDatTaiKhoan email={hs?.email ?? nd.email ?? null} ngonNgu={nn} chiaSe={!!hs?.data_sharing_enabled} />
    </KhungHoSo>
  );
}
