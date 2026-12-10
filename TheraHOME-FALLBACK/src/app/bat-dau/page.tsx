import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { batBuocDangNhap } from "@/lib/phien";
import { layHoSo } from "@/lib/du-lieu";
import { CacCauHoi } from "./cac-cau-hoi";

export const metadata: Metadata = { title: "Bắt đầu · TheraHOME" };

export default async function TrangBatDau() {
  const nd = await batBuocDangNhap();
  const hs = await layHoSo(nd.id);
  if (hs?.onboarding_completed) redirect(hs.country_confirmed ? "/" : "/bat-dau/quoc-gia");
  return <CacCauHoi />;
}
