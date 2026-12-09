import type { Metadata } from "next";
import { batBuocDangNhap } from "@/lib/phien";
import { layHoSo } from "@/lib/du-lieu";
import { VietBai } from "@/components/cong-dong/VietBai";
import { layAnhChup } from "../anh-chup";

export const metadata: Metadata = { title: "Tạo bài viết · TheraHOME" };

/* Màn Tạo bài viết. Dịch từ TheraHOME-APP/app/community/create.tsx.
 * Nhận `?loai=` (= params.type: image | progress | exercise) và
 * `?thanh-tich=program` / `?moc=7` (= params.achievement / milestone).
 * (09/12/2026) */
export default async function TrangVietBai({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const nd = await batBuocDangNhap();
  const q = await searchParams;
  const [hs, ac] = await Promise.all([layHoSo(nd.id), layAnhChup(nd.id)]);
  const loai = q.loai ?? q.type;
  const thanhTich = q["thanh-tich"] ?? q.achievement ?? null;
  const moc = q.moc ?? q.milestone ?? null;
  return (
    <VietBai
      ten={String(hs?.full_name ?? "").trim() || null}
      tenDuPhong={nd.ten || nd.email || "Bạn"}
      anh={hs?.avatar_url ?? null}
      anhChup={ac?.anhChup ?? null}
      giaiDoan={ac?.giaiDoan ?? null}
      loaiDau={thanhTich ? "progress" : loai === "progress" || loai === "exercise" || loai === "image" ? loai : "text"}
      thanhTich={!!thanhTich}
      chuDau={thanhTich === "program" ? "🎉 Tôi vừa hoàn thành lộ trình đầu tiên cùng TheraHOME!" : moc ? `🎉 Tôi vừa hoàn thành ${moc} ngày liên tục cùng TheraHOME!` : ""}
    />
  );
}
