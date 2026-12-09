import type { Metadata } from "next";
import { batBuocDangNhap } from "@/lib/phien";
import { docTheoChu, layChuongTrinh, layThiTruong, thayDuoc } from "@/lib/du-lieu";
import { HoSoCongDong } from "@/components/cong-dong/HoSoCongDong";
import { ThanhQuayLai } from "@/components/cong-dong/ThanhQuayLai";
import { chuyenBai } from "@/components/cong-dong/chung";
import { layBaiChinhThuc, layBaiTheoId, layHoSoCongDong } from "../../du-lieu";

export const metadata: Metadata = { title: "Hồ sơ cộng đồng · TheraHOME" };

/* Hồ sơ cộng đồng. Dịch từ TheraHOME-APP/app/community/profile/[userId].tsx.
 * `official` = trang của TheraHOME. Số liệu (chuỗi, lộ trình xong, số bài)
 * app lấy qua RPC get_community_profile; ở đây tính từ bản sao D1 theo cùng
 * định nghĩa. (09/12/2026) */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dong = Record<string, any>;

export default async function TrangHoSoCongDong({ params }: { params: Promise<{ id: string }> }) {
  const nd = await batBuocDangNhap();
  const { id } = await params;
  const chinhThuc = id === "official";
  const cuaToi = !chinhThuc && id === nd.id;

  const [tt, hs, an] = await Promise.all([
    layThiTruong(nd.id),
    chinhThuc ? null : layHoSoCongDong(id),
    docTheoChu("hidden_community_posts", nd.id),
  ]);

  if (!chinhThuc && !hs) {
    return (
      <div className="troi-cong-dong min-h-dvh pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-[34rem]">
          <ThanhQuayLai ve="/cong-dong" tieuDe="Hồ sơ cộng đồng" />
          <p className="mt-[30vh] text-center" style={{ color: "rgba(255,255,255,0.55)" }}>Không tìm thấy hồ sơ</p>
        </div>
      </div>
    );
  }

  const daAn = new Set(an.map((h) => h.post_id));
  const goc: Dong[] = chinhThuc ? await layBaiChinhThuc() : hs!.bai;
  const bai = goc
    .filter((b) => thayDuoc(b, nd.id) && !daAn.has(b.id))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, 200)
    .map((b) => chuyenBai(b, tt));

  let daLuu: ReturnType<typeof chuyenBai>[] = [];
  let ct: { id: string; ten: string; ngay: number; tong: number; chuoi: number; tuanThu: number }[] = [];
  if (cuaToi) {
    const [luu, cts] = await Promise.all([docTheoChu("post_saves", nd.id), layChuongTrinh(nd.id)]);
    daLuu = (await layBaiTheoId(luu.map((s) => String(s.post_id))))
      .filter((b) => thayDuoc(b, nd.id))
      .map((b) => chuyenBai(b, tt));
    ct = cts.map((c) => ({ id: c.id, ten: c.sanPham.ten, ngay: c.ngayHienTai, tong: c.sanPham.tongNgay, chuoi: c.chuoi, tuanThu: c.tuanThu }));
  }

  return (
    <HoSoCongDong
      chinhThuc={chinhThuc}
      cuaToi={cuaToi}
      nguoi={hs ? { id: hs.id, ten: hs.ten, anh: hs.anh, chuoi: hs.chuoi, loTrinhXong: hs.loTrinhXong, soBai: hs.soBai } : null}
      bai={bai}
      daLuu={daLuu}
      chuongTrinh={ct}
    />
  );
}
