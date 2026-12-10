import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { batBuocDangNhap } from "@/lib/phien";
import { layHoSo } from "@/lib/du-lieu";
import { ChonQuocGia } from "./chon-quoc-gia";

export const metadata: Metadata = { title: "Quốc gia · TheraHOME" };

export default async function TrangQuocGia() {
  const nd = await batBuocDangNhap();
  const hs = await layHoSo(nd.id);
  if (hs?.country_confirmed) redirect("/");
  return <ChonQuocGia />;
}
