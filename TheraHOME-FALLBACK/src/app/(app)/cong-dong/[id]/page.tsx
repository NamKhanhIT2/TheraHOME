import type { Metadata } from "next";
import { batBuocDangNhap } from "@/lib/phien";
import { docMot, docTheoChu, layBinhLuan, layThiTruong, thayDuoc } from "@/lib/du-lieu";
import { ChiTietBai, type BinhLuan } from "@/components/cong-dong/ChiTietBai";
import { ThanhQuayLai } from "@/components/cong-dong/ThanhQuayLai";
import { chuyenBai } from "@/components/cong-dong/chung";
import { demCamXucBinhLuan } from "../du-lieu";

export const metadata: Metadata = { title: "Bài viết · TheraHOME" };

/* Chi tiết bài viết. Dịch từ TheraHOME-APP/app/community/[postId].tsx.
 * `?binh-luan=` (= commentId/parentCommentId của app) cuộn tới và tô sáng
 * một bình luận — thông báo bình luận mở thẳng tới đây. (09/12/2026) */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dong = Record<string, any>;

function thanhBinhLuan(c: Dong, dem: Map<string, Record<string, number>>, traLoi: BinhLuan[] = []): BinhLuan {
  return {
    id: String(c.id),
    tacGiaId: c.author_id ?? null,
    ten: c.author_name || "Thành viên TheraHOME",
    anh: c.author_avatar_url ?? null,
    noiDung: c.text ?? "",
    anhDinh: c.image_url ?? null,
    taoLuc: String(c.created_at ?? new Date().toISOString()),
    soThich: Number(c.likes_count) || 0,
    demCamXuc: dem.get(String(c.id)) ?? {},
    traLoi,
  };
}

export default async function TrangBaiViet({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ "binh-luan"?: string }> }) {
  const nd = await batBuocDangNhap();
  const { id } = await params;
  const { "binh-luan": den } = await searchParams;

  const [p, tt, chan, an, camXuc, luu] = await Promise.all([
    docMot("community_posts", id),
    layThiTruong(nd.id),
    docTheoChu("blocked_community_users", nd.id),
    docTheoChu("hidden_community_posts", nd.id),
    docTheoChu("post_likes", nd.id),
    docTheoChu("post_saves", nd.id),
  ]);
  const daChan = new Set(chan.map((c) => c.blocked_id));
  const thay = p && thayDuoc(p, nd.id) && !an.some((h) => h.post_id === id) && !daChan.has(p.author_id);

  if (!thay) {
    return (
      <div className="troi-cong-dong min-h-dvh pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-[34rem]">
          <ThanhQuayLai ve="/cong-dong" tieuDe="Bài viết" />
          <p className="mt-[30vh] text-center text-[16px]" style={{ color: "rgba(255,255,255,0.55)" }}>
            Không tìm thấy bài viết
          </p>
        </div>
      </div>
    );
  }

  const bl = await layBinhLuan(id, nd.id);
  const ids = bl.binhLuan.flatMap((c: Dong) => [String(c.id), ...c.traLoi.map((r: Dong) => String(r.id))]);
  const dem = await demCamXucBinhLuan(ids);
  const binhLuan = bl.binhLuan.map((c: Dong) => thanhBinhLuan(c, dem, c.traLoi.map((r: Dong) => thanhBinhLuan(r, dem))));

  return (
    <ChiTietBai
      uid={nd.id}
      bai={chuyenBai(p, tt)}
      camXuc={camXuc.find((l) => l.post_id === id)?.reaction ?? null}
      daLuu={luu.some((s) => s.post_id === id)}
      binhLuan={binhLuan}
      camXucBinhLuan={Object.fromEntries(bl.camXucCuaToi)}
      den={den ?? null}
    />
  );
}
