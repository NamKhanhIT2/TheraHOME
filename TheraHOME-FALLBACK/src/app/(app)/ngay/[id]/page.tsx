import { redirect } from "next/navigation";
import { batBuocDangNhap } from "@/lib/phien";
import { docMot, layChuongTrinh, layTienDo } from "@/lib/du-lieu";
import { ManNgay, ThanhQuayLai } from "@/components/ngay/ManNgay";

/* Màn Ngày: /ngay/<program_day_id>. Dịch từ TheraHOME-APP/app/day/[dayId].tsx.
 *
 * Màn này cũng được mở bằng link trực tiếp (thông báo, lịch sử), nên tự
 * kiểm cổng như app: lộ trình chưa xuất bản hay giai đoạn trả phí chưa mua
 * (trừ review) thì về Lộ trình. Cờ lấy nguyên từ layTienDo. (09/12/2026) */

/** 'youtu.be/x', '?v=x', '/embed/x' → x (youtubeVideoId của app). */
function idYoutube(url: string) {
  return url.match(/youtu\.be\/([^?&/]+)/)?.[1] ?? url.match(/[?&]v=([^?&/]+)/)?.[1] ?? url.match(/youtube\.com\/embed\/([^?&/]+)/)?.[1] ?? "";
}
function chuanUrl(url: string) {
  const v = url?.trim();
  if (!v) return "";
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export default async function TrangNgay(props: PageProps<"/ngay/[id]">) {
  const nd = await batBuocDangNhap();
  const { id } = await props.params;

  const dong = await docMot("program_days", id);
  const ct = dong ? (await layChuongTrinh(nd.id)).find((c) => c.sanPham.id === dong.product_id) : null;
  if (dong && !ct) redirect(`/lo-trinh?sp=${encodeURIComponent(dong.product_id)}`);
  if (ct && !ct.sanPham.daXuatBan) redirect("/lo-trinh");
  const td = ct ? await layTienDo(nd.id, ct) : null;
  const n = td?.ngay.find((x) => x.id === id);

  if (!ct || !td || !n) {
    // App: ngày không tìm thấy → giữ thanh quay lại và nói rõ, không để trống.
    return (
      <div className="min-h-svh" style={{ background: "#060D14" }}>
        <div className="an-toan-tren mx-auto w-full max-w-[34rem]">
          <ThanhQuayLai tieuDe={dong ? `Ngày ${dong.day_number}` : "Ngày"} />
          <div className="flex min-h-[60svh] flex-col items-center justify-center px-[20px]">
            <p className="text-center text-[16px] font-semibold leading-[23px] text-white">Chưa có link dụng cụ hỗ trợ</p>
            <p className="mt-[8px] text-center text-[16px] leading-[23px]" style={{ color: "rgba(255,255,255,0.65)" }}>
              Chúng tôi sẽ thông báo ngay khi video bài tập sẵn sàng. Cảm ơn bạn đã kiên nhẫn!
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Giai đoạn phải mua mà chưa mua: app đưa tới trang mua (đang bán) hoặc về
  // Lộ trình. Web không bán nên luôn về Lộ trình.
  if (n.biAn && !td.laReview) redirect("/lo-trinh");

  const traPhi = n.giaiDoanTraPhi;
  const khoaTienDo = traPhi ? !n.moDuoc : n.trangThai === "locked" || n.trangThai === "upcoming";
  const ghiDuoc = traPhi ? n.moDuoc && n.trangThai !== "done" : n.trangThai === "current" || n.trangThai === "missed";

  const xem = n.muxId ? await docMot("day_video_watch", `${ct.id}|${id}`) : null;
  const video = chuanUrl(n.video);

  return (
    <ManNgay
      key={id}
      du={{
        upId: ct.id,
        dayId: id,
        soNgay: n.soNgay,
        tenGd: td.giaiDoan.find((g) => g.id === n.giaiDoanId)?.ten ?? "",
        daXong: n.trangThai === "done",
        khoaTienDo,
        ghiDuoc,
        hoiDau: n.moDuoc && n.diemDau == null,
        laReview: td.laReview,
        video,
        youtubeId: idYoutube(video),
        muxId: n.muxId,
        daXem:
          xem && xem.playback_id === n.muxId
            ? { buckets: Array.isArray(xem.buckets) ? xem.buckets.map(Number) : [], viTri: Number(xem.last_position_sec) || 0, thoiLuong: Number(xem.duration_sec) || 0 }
            : null,
        congCuUrl: chuanUrl(n.congCuUrl),
        congCuNhan: n.congCuNhan,
        tongNgay: td.tongNgayTruyCap || ct.sanPham.tongNgay,
      }}
    />
  );
}
