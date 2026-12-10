import { cookies } from "next/headers";
import { batBuocDangNhap } from "@/lib/phien";
import {
  chonChuongTrinh,
  layLoiKichHoat,
  docBang,
  docTheoChu,
  layChuongTrinh,
  layHoSo,
  layMuiGio,
  laySanPham,
  layTienDo,
  ngayDiaPhuong,
} from "@/lib/du-lieu";
import { LoTrinh, type KhuyenMai, type NgayLT } from "@/components/lo-trinh/LoTrinh";

/* Tab Lộ trình. Dịch từ TheraHOME-APP/app/(tabs)/roadmap.tsx.
 *
 * Mọi luật (ngày nào mở được, giai đoạn trả phí, mốc "Hôm nay", giai đoạn
 * nào mở sẵn, khảo sát cuối giai đoạn) tính một lần ở đây trên máy chủ từ
 * cờ của layTienDo; phần client chỉ vẽ và giữ trạng thái bấm (tháng đang
 * xem, giai đoạn gập/mở, cổng điểm đau). Chọn máy bằng ?sp=<product_id>.
 * (09/12/2026) */

const THU = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];

export default async function TrangLoTrinh(props: PageProps<"/lo-trinh">) {
  const nd = await batBuocDangNhap();
  // Máy đang chọn: ?sp trước, rồi cookie `san_pham` dùng chung với Trang chủ
  // (thay cho selectedProductId lưu trên máy của app).
  const sp = (await props.searchParams).sp;
  const daChon = typeof sp === "string" ? sp : ((await cookies()).get("san_pham")?.value ?? null);

  const [dsCt, sanPham, hoSo, tz] = await Promise.all([layChuongTrinh(nd.id), laySanPham(), layHoSo(nd.id), layMuiGio()]);
  const laReview = hoSo?.account_type === "review";

  // useRoadmapProducts: lộ trình đã xuất bản + lộ trình chưa xuất bản mà
  // khách (không phải review) đã kích hoạt. Tên là phần sau dấu "·".
  const daKichHoat = new Set(dsCt.map((c) => c.sanPham.id));
  const dsMay = sanPham.filter((p) => p.daXuatBan || (!laReview && daKichHoat.has(p.id))).map((p) => ({ id: p.id, ten: p.tenNgan }));

  // Máy đang xem: ?sp nếu nằm trong danh sách (kể cả máy chưa kích hoạt — app
  // hiện thẻ kích hoạt cho nó), không thì chuỗi chọn của app.
  const ctChon = await chonChuongTrinh(nd.id, daChon);
  const mayId =
    (daChon && dsMay.some((m) => m.id === daChon) ? daChon : null) ??
    (ctChon && dsMay.some((m) => m.id === ctChon.sanPham.id) ? ctChon.sanPham.id : null) ??
    dsMay[0]?.id ??
    null;
  const may = sanPham.find((p) => p.id === mayId) ?? null;
  const ct = dsCt.find((c) => c.sanPham.id === mayId) ?? null;

  const chung = { dsMay, mayId, tenMay: may?.tenNgan ?? "" };

  if (!may) return <LoTrinh du={{ ...chung, kieu: "trong" }} />;
  if (!may.daXuatBan) return <LoTrinh du={{ ...chung, kieu: "sap-co" }} />;
  if (!ct) return <LoTrinh du={{ ...chung, kieu: "chua-kich-hoat", loiTruoc: await layLoiKichHoat(nd.id) }} />;

  const [td, cauHoi, daLam, khuyenMai] = await Promise.all([
    layTienDo(nd.id, ct),
    docBang("quiz_questions"),
    docTheoChu("user_quiz_attempts", nd.id),
    docBang("phase_promos"),
  ]);
  if (!td.ngay.length) return <LoTrinh du={{ ...chung, kieu: "sap-co" }} />;

  const tenGd = new Map(td.giaiDoan.map((g) => [g.id, g.ten]));

  // Mốc "Hôm nay": review theo tiến độ đã tới (useAccessibleProgress), khách
  // thường theo lịch; rồi bám vào một ngày có thật (todayMarkerDay).
  const moc0 = laReview ? td.ngaySo : ct.ngayHienTai;
  const moc = td.ngay.some((n) => n.soNgay === moc0)
    ? moc0
    : ([...td.ngay].reverse().find((n) => n.soNgay <= moc0) ?? td.ngay[0]).soNgay;

  const ngay: NgayLT[] = td.ngay.map((n) => ({
    id: n.id,
    soNgay: n.soNgay,
    nghi: n.loai === "rest",
    gd: n.giaiDoanId ?? "",
    tenGd: (n.giaiDoanId && tenGd.get(n.giaiDoanId)) || "",
    trangThai: n.trangThai,
    moDuoc: n.moDuoc,
    biAn: n.biAn,
    daMuaMo: n.daMuaMo,
    // dayBoughtWaiting: đã mua giai đoạn nhưng chưa qua 49 giờ.
    choMua: n.giaiDoanTraPhi && !!n.giaiDoanId && td.daMua.has(n.giaiDoanId) && !n.daMuaMo,
    coDiem: n.diemDau != null,
  }));
  const hienThi = ngay.filter((n) => !n.biAn);

  // Giai đoạn mở sẵn: giai đoạn của hôm nay (currentPhaseId).
  const gdHienTai =
    (hienThi.find((n) => n.trangThai === "current") ?? hienThi.find((n) => n.soNgay === moc))?.gd ?? hienThi[hienThi.length - 1]?.gd ?? null;

  // Khảo sát cuối giai đoạn (PhaseFooter + useQuizResolvedMap).
  const coCauHoi = new Set<string>();
  const coCauHoiHienDuoc = new Set<string>();
  for (const q of cauHoi) {
    coCauHoi.add(q.phase_id);
    const c = (q.content ?? {}) as Record<string, { question?: string } | undefined>;
    const ban = c.vi ?? Object.values(c).find((e) => e?.question);
    if (ban?.question) coCauHoiHienDuoc.add(q.phase_id);
  }
  const daKhaoSat = new Set(daLam.map((a) => a.phase_id as string));

  // Thứ tự giai đoạn theo danh sách ngày, như app.
  const thuTuGd: string[] = [];
  for (const n of ngay) if (!thuTuGd.includes(n.gd)) thuTuGd.push(n.gd);
  const ngayCuoiGd = new Map<string, number>();
  for (const n of ngay) ngayCuoiGd.set(n.gd, Math.max(ngayCuoiGd.get(n.gd) ?? 0, n.soNgay));
  const biKhoa = new Set(ngay.filter((n) => n.biAn).map((n) => n.gd));

  // phaseAllDone: mọi ngày tập của giai đoạn đã xong hoặc đã qua.
  const xongHet = new Map<string, boolean>();
  for (const n of ngay) {
    if (n.nghi) continue;
    xongHet.set(n.gd, (xongHet.get(n.gd) ?? true) && (n.trangThai === "done" || n.trangThai === "missed"));
  }
  const daXuLy = (gd: string) => !coCauHoi.has(gd) || daKhaoSat.has(gd);

  // bottomPromoPhase: giai đoạn sau giai đoạn cuối còn xem được, khi giai
  // đoạn đó đã chạy hết và đã làm khảo sát.
  let theKhuyenMai: KhuyenMai | null = null;
  {
    let cuoi = -1;
    for (let i = 0; i < thuTuGd.length; i++) if (!biKhoa.has(thuTuGd[i])) cuoi = i;
    const xong = thuTuGd[cuoi];
    const sau = thuTuGd[cuoi + 1];
    if (cuoi >= 0 && sau && (laReview || xongHet.get(xong)) && daXuLy(xong)) {
      const km = khuyenMai.find((p) => p.phase_id === sau);
      // PhaseUnlockPromo: bán đang tắt thì không hiện gì cả. Thẻ "Mở khoá"
      // là mua trong app (IAP) — web không bán, nên chỉ còn thẻ giới thiệu
      // sản phẩm thật (cross-sell), là link ngoài.
      if (km && km.sales_enabled !== false && (km.cross_sell_title || km.cross_sell_description)) {
        theKhuyenMai = {
          tieuDe: km.cross_sell_title ?? "",
          nhan: km.cross_sell_badge ?? "",
          moTa: km.cross_sell_description ?? "",
          link: km.cross_sell_cta_url ?? "",
          video: km.cross_sell_video_url ?? "",
        };
      }
    }
  }

  const giaiDoan = thuTuGd.map((id) => ({
    id,
    ten: tenGd.get(id) ?? "",
    biKhoa: biKhoa.has(id),
    // Bán tạm dừng: giai đoạn khoá ẩn luôn cả tiêu đề (salesEnabled === false).
    banDangMo: td.traPhi.get(id)?.banDangMo ?? false,
    ngayCuoi: ngayCuoiGd.get(id) ?? 0,
    // PhaseFooter.enabled
    moKhaoSat: laReview || ct.ngayHienTai >= (ngayCuoiGd.get(id) ?? Infinity),
    coKhaoSat: coCauHoiHienDuoc.has(id),
    daKhaoSat: daKhaoSat.has(id),
  }));

  const homNay = ngayDiaPhuong(tz);
  const [nam, thang, ngayThang] = homNay.split("-").map(Number);
  const thu = new Date(Date.UTC(nam, thang - 1, ngayThang)).getUTCDay();

  return (
    <LoTrinh
      du={{
        ...chung,
        kieu: "lo-trinh",
        upId: ct.id,
        laReview,
        ngay,
        giaiDoan,
        moc,
        gdHienTai,
        homNay,
        ngayKichHoat: ngayDiaPhuong(tz, new Date(ct.kichHoatLuc)),
        soXong: hienThi.filter((n) => n.trangThai === "done").length,
        tongNgay: td.tongNgayTruyCap || ngay.length,
        dongNgay: `${THU[thu]}, ${ngayThang} tháng ${thang}`,
        theKhuyenMai,
      }}
    />
  );
}
