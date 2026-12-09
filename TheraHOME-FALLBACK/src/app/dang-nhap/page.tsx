import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { layNguoiDung } from "@/lib/phien";
import { layEnv } from "@/lib/d1";
import { FormDangNhap } from "./form-dang-nhap";

export const metadata: Metadata = { title: "Đăng nhập · TheraHOME" };

export default async function TrangDangNhap() {
  if (await layNguoiDung()) redirect("/");
  const env = (await layEnv()) as unknown as Record<string, string | undefined>;
  const doc = (ten: string) => env[ten] ?? process.env[ten] ?? "";
  // Client ID đầu tiên trong danh sách là client WEB: Google Identity
  // Services chỉ cấp token cho client đã khai origin của trang này.
  const google = doc("GOOGLE_CLIENT_IDS").split(",")[0]?.trim() || null;
  const appleWeb = doc("APPLE_WEB_SERVICES_ID") || null;
  return <FormDangNhap googleClientId={google} appleServicesId={appleWeb} />;
}
