"use server";

import { redirect } from "next/navigation";
import { batBuocDangNhap } from "@/lib/phien";
import { layHoSo } from "@/lib/du-lieu";
import { xepHang } from "@/lib/ghi";
import { CAU_HOI, QUOC_GIA } from "./cau-hoi";

/* Bước đầu cho tài khoản mới, đúng như app (10/12/2026):
 *   app/(onboarding)/consent.tsx → onboarding_completed + treatment_area + goal
 *   app/(onboarding)/country.tsx → language + country + country_confirmed
 * Các câu trả lời khác app cũng không lưu lên máy chủ. */

export async function xongCauHoi(traLoi: Record<string, string | string[]>) {
  const nd = await batBuocDangNhap();
  const chon = (k: string) => {
    const v = traLoi[k];
    const q = CAU_HOI.find((c) => c.key === k);
    return typeof v === "string" && q?.options.includes(v) ? v : null;
  };
  const sua: Record<string, unknown> = { onboarding_completed: true };
  const vung = chon("priority_zone");
  const mucTieu = chon("goal_main");
  if (vung) sua.treatment_area = vung;
  if (mucTieu) sua.goal = mucTieu;
  const hs = await layHoSo(nd.id);
  await xepHang(nd.id, "ho_so", sua, { ghi: hs ? [{ bang: "profiles", khoa: nd.id, chu: nd.id, du_lieu: { ...hs, ...sua } }] : [] });
  redirect(hs?.country_confirmed ? "/" : "/bat-dau/quoc-gia");
}

export async function chonQuocGia(luaChon: string) {
  const nd = await batBuocDangNhap();
  const qg = QUOC_GIA.find((q) => q.option === luaChon);
  if (!qg) return;
  const hs = await layHoSo(nd.id);
  if (hs?.country_confirmed) redirect("/");
  const sua = { language: qg.language, language_explicit: true, country: qg.country, country_confirmed: true };
  await xepHang(nd.id, "ho_so", sua, { ghi: hs ? [{ bang: "profiles", khoa: nd.id, chu: nd.id, du_lieu: { ...hs, ...sua } }] : [] });
  redirect("/");
}
