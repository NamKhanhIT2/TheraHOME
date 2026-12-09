import { batBuocDangNhap } from "@/lib/phien";
import { ThanhTab } from "@/components/ThanhTab";
import { DatMuiGio } from "@/components/DatMuiGio";

/** Mọi màn của app (4 tab, Ngày, Hồ sơ…) đều cần đăng nhập và dùng chung
 * thanh tab nổi. Mỗi tab tự vẽ nền của mình (quy tắc 31). (09/12/2026) */
export default async function KhungApp({ children }: { children: React.ReactNode }) {
  await batBuocDangNhap();
  return (
    <>
      <DatMuiGio />
      {children}
      <ThanhTab />
    </>
  );
}
