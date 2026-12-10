import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { layNguoiDung } from "@/lib/phien";
import { FormDangKy } from "./form-dang-ky";

export const metadata: Metadata = { title: "Tạo tài khoản · TheraHOME" };

export default async function TrangDangKy() {
  if (await layNguoiDung()) redirect("/");
  return <FormDangKy />;
}
