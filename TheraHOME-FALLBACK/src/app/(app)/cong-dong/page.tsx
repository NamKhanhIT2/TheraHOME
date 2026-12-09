import type { Metadata } from "next";
import { batBuocDangNhap } from "@/lib/phien";
import { docTheoChu, layBangTin, layHoSo, layThongBao } from "@/lib/du-lieu";
import { BangTin } from "@/components/cong-dong/BangTin";
import { chuyenBai, type Bai } from "@/components/cong-dong/chung";
import { diemDanhHomNay, layNoiBat, layThuThach, type ThanhVien, type ThuThach } from "./du-lieu";

export const metadata: Metadata = { title: "Cộng đồng · TheraHOME" };

/* Tab Cộng đồng. Dịch từ TheraHOME-APP/app/(tabs)/community/index.tsx.
 * Máy chủ đọc D1 một lượt (bảng tin đã lọc duyệt/ẩn/chặn/thị trường, dải
 * thành viên, thử thách, chuông) rồi đưa xuống phần client. Bảng tin trang
 * đầu 20 bài như DEFAULT_POSTS_PAGE_SIZE; cuộn tới cuối thì tải thêm.
 * (09/12/2026) */

/** Chuông của Cộng đồng chỉ đếm việc của Cộng đồng (isCommunityNotification). */
const LOAI_CONG_DONG = new Set(["post_reaction", "post_comment", "comment_reply", "comment_reaction", "post_moderation", "blog"]);

export default async function TrangCongDong({ searchParams }: { searchParams: Promise<{ content?: string }> }) {
  const nd = await batBuocDangNhap();
  const { content } = await searchParams;

  let bai: Bai[] = [];
  let camXuc: Record<string, string> = {};
  let luu: string[] = [];
  let het = true;
  let loi = false;
  let noiBat: ThanhVien[] = [];
  let thuThach: ThuThach | null = null;
  let chuaDoc = 0;
  let daDiemDanh = false;
  let anhCuaToi: string | null = null;

  try {
    const [bt, hs, chan, tb, dd, tt] = await Promise.all([
      layBangTin(nd.id),
      layHoSo(nd.id),
      docTheoChu("blocked_community_users", nd.id),
      layThongBao(nd.id),
      diemDanhHomNay(nd.id),
      layThuThach(nd.id),
    ]);
    const dau = bt.bai.slice(0, 20);
    bai = dau.map((b) => chuyenBai(b, bt.thiTruong));
    camXuc = Object.fromEntries(dau.filter((b) => bt.camXucCuaToi.has(b.id)).map((b) => [b.id, bt.camXucCuaToi.get(b.id)!]));
    luu = dau.filter((b) => bt.daLuu.has(b.id)).map((b) => String(b.id));
    het = bt.bai.length <= 20;
    anhCuaToi = hs?.avatar_url ?? null;
    chuaDoc = tb.filter((n) => !n.read && LOAI_CONG_DONG.has(n.type)).length;
    daDiemDanh = !!dd;
    thuThach = tt;
    noiBat = await layNoiBat(nd.id, new Set(chan.map((c) => String(c.blocked_id))));
  } catch (e) {
    console.error("cong-dong", e);
    loi = true;
  }

  return (
    <BangTin
      uid={nd.id}
      bai={bai}
      camXuc={camXuc}
      luu={luu}
      het={het}
      loi={loi}
      noiBat={noiBat}
      thuThach={thuThach}
      chuaDoc={chuaDoc}
      daDiemDanh={daDiemDanh}
      anhCuaToi={anhCuaToi}
      ngCanh={content === "ad" || content === "blog" ? content : null}
    />
  );
}
