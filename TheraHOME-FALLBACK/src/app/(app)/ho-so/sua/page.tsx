import type { Metadata } from "next";
import { batBuocDangNhap } from "@/lib/phien";
import { docBang, layHoSo } from "@/lib/du-lieu";
import { ThanhQuayLai } from "@/components/cong-dong/ThanhQuayLai";
import { KhungHoSo } from "@/components/ho-so/chung";
import { SuaHoSo } from "@/components/ho-so/SuaHoSo";

export const metadata: Metadata = { title: "Chỉnh sửa hồ sơ · TheraHOME" };

/* Chỉnh sửa hồ sơ. Dịch từ TheraHOME-APP/app/profile/edit.tsx.
 * Lựa chọn "Vùng đang tập" / "Mục tiêu" lấy từ onboarding_question_texts
 * (bản vi; dự phòng là questions trong src/lib/mockData.ts). Câu trả lời đã
 * lưu bằng tiếng Anh/Malay được quy về đúng lựa chọn tiếng Việt cùng vị trí,
 * như localizeSavedAnswer. (09/12/2026) */

const DU_PHONG: Record<string, string[]> = {
  priority_zone: ["Cổ – vai – gáy", "Lưng & tư thế", "Toàn thân"],
  goal_main: ["Ngủ ngon hơn", "Làm việc đỡ mỏi hơn", "Xây dựng thói quen chăm sóc cột sống", "Tất cả – Lộ trình toàn diện"],
};
// Tên cũ của lựa chọn thứ 2 trước khi đổi chữ (legacyOptionIndex của app).
const CU: Record<string, Record<string, number>> = {
  priority_zone: { "Lưng & cột sống": 1, "Back & spine": 1, "Belakang & tulang belakang": 1 },
};

export default async function TrangSuaHoSo() {
  const nd = await batBuocDangNhap();
  const [hs, cauHoi] = await Promise.all([layHoSo(nd.id), docBang("onboarding_question_texts")]);
  const lc = (ngonNgu: string, khoa: string): string[] | undefined =>
    cauHoi.find((q) => q.language === ngonNgu && q.question_key === khoa)?.options;
  const quyVe = (khoa: string, gt: string | null | undefined, ds: string[]) => {
    if (!gt) return "";
    const i = ["vi", "en", "ms"].map((n) => lc(n, khoa)?.indexOf(gt) ?? -1).find((x) => x >= 0);
    const j = i != null && i >= 0 ? i : CU[khoa]?.[gt];
    return j != null && j >= 0 ? (ds[j] ?? gt) : gt;
  };
  const vung = lc("vi", "priority_zone") ?? DU_PHONG.priority_zone;
  const mucTieu = lc("vi", "goal_main") ?? DU_PHONG.goal_main;

  return (
    <KhungHoSo>
      <ThanhQuayLai ve="/ho-so" tieuDe="Chỉnh sửa hồ sơ" />
      <SuaHoSo
        anh={hs?.avatar_url ?? null}
        ten={hs?.full_name ?? ""}
        sdt={hs?.phone ?? ""}
        vung={quyVe("priority_zone", hs?.treatment_area, vung)}
        mucTieu={quyVe("goal_main", hs?.goal, mucTieu)}
        dsVung={vung}
        dsMucTieu={mucTieu}
      />
    </KhungHoSo>
  );
}
