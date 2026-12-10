import { redirect } from "next/navigation";
import { batBuocDangNhap } from "@/lib/phien";
import { layHoSo } from "@/lib/du-lieu";
import { ThanhTab } from "@/components/ThanhTab";
import { DatMuiGio } from "@/components/DatMuiGio";

/** Mọi màn của app (4 tab, Ngày, Hồ sơ…) đều cần đăng nhập và dùng chung
 * thanh tab nổi. Mỗi tab tự vẽ nền của mình (quy tắc 31). (09/12/2026) */
export default async function KhungApp({ children }: { children: React.ReactNode }) {
  const nd = await batBuocDangNhap();
  // Cổng giống RootNavigator của app: chưa xong câu hỏi / chưa chọn quốc gia
  // thì đi làm trước. Tài khoản review bỏ qua mọi cổng.
  if (nd.loai !== "review") {
    const hs = await layHoSo(nd.id);
    if (hs && !hs.onboarding_completed) redirect("/bat-dau");
    if (hs && !hs.country_confirmed) redirect("/bat-dau/quoc-gia");
  }
  return (
    <>
      <DatMuiGio />
      {children}
      <ThanhTab />
    </>
  );
}
