"use client";

import { OKichHoat } from "@/components/OKichHoat";
import { Fragment, useCallback, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { ghiDiemDau } from "@/app/hanh-dong";
import { ThangDau } from "@/components/ngay/ThangDau";
import { HopLienKetNgoai } from "@/components/ngay/HopLienKetNgoai";
import type { TrangThaiNgay } from "@/lib/du-lieu";
import { ChonMay } from "./ChonMay";
import { LichThang } from "./LichThang";
import { TheHomNay } from "./TheHomNay";
import { NutNgay } from "./NutNgay";
import { ChanGiaiDoan } from "./ChanGiaiDoan";
import s from "./lo-trinh.module.css";

/* Thân màn Lộ trình. Dịch từ TheraHOME-APP/app/(tabs)/roadmap.tsx:
 * tiêu đề + chọn máy → lịch tháng → thẻ hôm nay → khoảng đệm tới mép màn
 * hình → danh sách ngày theo giai đoạn (gập/mở) → khảo sát cuối giai đoạn.
 * Mọi cờ đã tính ở page.tsx; ở đây chỉ vẽ và giữ trạng thái bấm.
 * (09/12/2026) */

export type NgayLT = {
  id: string;
  soNgay: number;
  nghi: boolean;
  gd: string;
  tenGd: string;
  trangThai: TrangThaiNgay;
  moDuoc: boolean;
  biAn: boolean;
  daMuaMo: boolean;
  choMua: boolean;
  coDiem: boolean;
};

type GiaiDoanLT = {
  id: string;
  ten: string;
  biKhoa: boolean;
  banDangMo: boolean;
  ngayCuoi: number;
  moKhaoSat: boolean;
  coKhaoSat: boolean;
  daKhaoSat: boolean;
};

export type KhuyenMai = { tieuDe: string; nhan: string; moTa: string; link: string; video: string };

type Chung = { dsMay: { id: string; ten: string }[]; mayId: string | null; tenMay: string };

export type DuLieuLoTrinh = Chung &
  (
    | { kieu: "trong" | "sap-co" }
    | { kieu: "chua-kich-hoat"; loiTruoc: string | null }
    | {
        kieu: "lo-trinh";
        upId: string;
        laReview: boolean;
        ngay: NgayLT[];
        giaiDoan: GiaiDoanLT[];
        moc: number;
        gdHienTai: string | null;
        homNay: string;
        ngayKichHoat: string;
        soXong: number;
        tongNgay: number;
        dongNgay: string;
        theKhuyenMai: KhuyenMai | null;
      }
  );

const MUTED = "rgba(255,255,255,0.65)";
const FAINT = "rgba(255,255,255,0.55)";
const HAIR = "rgba(255,255,255,0.12)";

/** Bề ngang từ đây trở lên là "máy tính bảng" (TABLET_MIN_WIDTH). */
const RONG_BANG = 700;

const len = (tre: number) => ({ className: s.len, style: { animationDelay: `${tre}ms` } });

export function LoTrinh({ du }: { du: DuLieuLoTrinh }) {
  return (
    <div className="mep-duoi min-h-svh">
      {/* Trời đứng yên sau nội dung cuộn, như VerticalGradient của app.
          Không z-index: phần nội dung (relative) vẽ sau nên nằm trên, còn
          hộp thoại z-50 vẫn ở trên thanh tab. */}
      <div aria-hidden className="troi-lotrinh fixed inset-0" />
      <div
        className="an-toan-tren relative mx-auto w-full max-w-[34rem] px-[14px]"
        style={{ paddingBottom: "calc(var(--nav-day) + 96px)" }}
      >
        <header {...len(0)} className={`${s.len} relative z-10 flex items-center justify-between gap-[12px] px-[6px] pt-[10px] pb-[6px]`}>
          <h1 className="min-w-0 shrink truncate text-[30px] font-bold leading-[36px] tracking-[-0.6px] text-white">Lộ trình</h1>
          {du.mayId ? (
            <div className="min-w-0 max-w-[62%] shrink">
              <ChonMay dsMay={du.dsMay} mayId={du.mayId} />
            </div>
          ) : null}
        </header>

        {du.kieu === "sap-co" ? (
          <div {...len(90)} className={`${s.len} mt-[16px]`}>
            <TheSapCo tenMay={du.tenMay} />
          </div>
        ) : du.kieu === "chua-kich-hoat" ? (
          <div {...len(90)} className={`${s.len} mt-[16px]`}>
            <TheKichHoat productId={du.mayId ?? ""} loiTruoc={du.loiTruoc} />
          </div>
        ) : du.kieu === "lo-trinh" ? (
          // key theo máy: đổi máy thì mọi giai đoạn về trạng thái gập/mở mặc định.
          <DanhSach key={du.mayId} du={du} />
        ) : null}
      </div>
    </div>
  );
}

function TheSapCo({ tenMay }: { tenMay: string }) {
  return (
    <div className="flex flex-col items-center rounded-[20px] border px-[16px] py-[28px]" style={{ background: "rgba(20,40,56,0.38)", borderColor: HAIR }}>
      <span className="grid size-[56px] place-items-center rounded-full" style={{ background: "rgba(255,255,255,0.06)" }}>
        <Icon name="clock" size={24} color="#3AA0F0" />
      </span>
      <h2 className="mt-[12px] text-center text-[18px] font-semibold leading-[24px] text-white">Lộ trình {tenMay} đang được hoàn thiện</h2>
      <p className="mt-[8px] text-center text-[16px] leading-[23px]" style={{ color: MUTED }}>
        Chúng tôi sẽ thông báo ngay khi video bài tập sẵn sàng. Cảm ơn bạn đã kiên nhẫn!
      </p>
    </div>
  );
}

/** ProductActivateCard: ô nhập số điện thoại/email, lộ trình mở ngay và
 * Supabase xác nhận ở lần đồng bộ sau (kichHoat, 10/12/2026). */
function TheKichHoat({ productId, loiTruoc }: { productId: string; loiTruoc: string | null }) {
  return (
    <div className="flex flex-col items-center rounded-[20px] border p-[16px]" style={{ background: "rgba(20,40,56,0.38)", borderColor: HAIR }}>
      <span className="grid size-[48px] place-items-center rounded-full" style={{ background: "rgba(255,255,255,0.06)" }}>
        <Icon name="lock" size={22} color="#3AA0F0" />
      </span>
      <h2 className="mt-[4px] text-center text-[18px] font-semibold leading-[24px] text-white">Lộ trình chưa được kích hoạt</h2>
      <p className="mt-[4px] text-center text-[14px] leading-[19px]" style={{ color: MUTED }}>
        Thiết bị này chưa được kích hoạt cho tài khoản của bạn. Nhập số điện thoại/email đã đặt hàng để mở khoá.
      </p>
      <OKichHoat productId={productId} loiTruoc={loiTruoc} />
    </div>
  );
}

function DanhSach({ du }: { du: Extract<DuLieuLoTrinh, { kieu: "lo-trinh" }> }) {
  const router = useRouter();
  const { ngay, giaiDoan, moc, gdHienTai } = du;
  const hienThi = ngay.filter((n) => !n.biAn);
  const homNay = ngay.find((n) => n.soNgay === moc) ?? null;
  const gd = new Map(giaiDoan.map((g) => [g.id, g]));

  // Gập/mở bằng tay giữ trong phiên; đổi máy thì DanhSach dựng lại (key).
  const [gapTay, setGapTay] = useState<Record<string, boolean>>({});
  const [cho, setCho] = useState<NgayLT | null>(null);
  const [dangGui, setDangGui] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  const moNgay = useCallback((id: string) => router.push(`/ngay/${id}`), [router]);

  /* useRequestDay: ngày bị chặn thì thôi; chưa có điểm đau thì hỏi trước;
   * có rồi thì mở luôn. `moDuoc` đã gồm luật giai đoạn trả phí và review. */
  const xinMo = (n: NgayLT) => {
    if (!n.moDuoc) return;
    if (n.coDiem) moNgay(n.id);
    else setCho(n);
  };
  const ghiDau = async (diem: number) => {
    if (!cho || dangGui) return;
    setDangGui(true);
    try {
      await ghiDiemDau(du.upId, cho.id, diem);
    } catch {
      // Ghi hỏng vẫn mở ngày, không nhốt khách trong hộp thoại (như app).
    }
    moNgay(cho.id);
    setDangGui(false);
    setCho(null);
  };

  /* Khoảng đệm: danh sách phải bắt đầu dưới mép màn hình trên điện thoại
   * (owner 2026-10-28), đo chứ không đoán. Trên máy rộng thì chỉ chừa 16px. */
  const vungTruoc = useRef<HTMLDivElement>(null);
  const [dem, setDem] = useState(0);
  useLayoutEffect(() => {
    const tinh = () => {
      const el = vungTruoc.current;
      if (!el) return;
      const day = el.getBoundingClientRect().bottom + window.scrollY;
      const nav = document.querySelector('nav[aria-label="Điều hướng chính"]');
      // navBottomOffset + 72: thân thanh tab 60 + 12 khoảng hở phía trên nó.
      // Thanh tab cố định nên đỉnh của nó là mép dưới vùng nhìn thấy lúc chưa cuộn.
      const mep = nav ? nav.getBoundingClientRect().top - 12 : window.innerHeight - 88;
      const toiMep = Math.max(0, mep - day);
      setDem(window.innerWidth >= RONG_BANG ? Math.min(toiMep, 16) : toiMep);
    };
    tinh();
    window.addEventListener("resize", tinh);
    return () => window.removeEventListener("resize", tinh);
  }, []);

  return (
    <>
      <div ref={vungTruoc}>
        <div {...len(60)}>
          <LichThang
            ngay={hienThi}
            ngayKichHoat={du.ngayKichHoat}
            homNay={du.homNay}
            soXong={du.soXong}
            tongNgay={du.tongNgay}
            onChon={xinMo}
          />
        </div>
        {homNay ? (
          <div {...len(110)}>
            <TheHomNay n={homNay} dongNgay={du.dongNgay} onBatDau={() => xinMo(homNay)} />
          </div>
        ) : null}
      </div>

      <div style={{ height: dem }} aria-hidden />

      {ngay.map((n, i) => {
        const sau = ngay[i + 1];
        const cuoiGd = !sau || sau.gd !== n.gd;
        const dauGd = i === 0 || ngay[i - 1].tenGd !== n.tenGd;
        const g = gd.get(n.gd);

        if (n.biAn) {
          if (!dauGd) return null;
          // Bán tạm dừng: khoá VÀ ẩn, không có lối nào vào trang mua.
          if (!g?.banDangMo) return null;
          // Đang bán: app hiện tiêu đề mờ có khoá, bấm vào trang mua (IAP).
          // Web không bán, nên tiêu đề chỉ để nhìn.
          return (
            <div key={n.id} {...len(200 + Math.min(i * 20, 200))}>
              <div className="flex items-center justify-between px-[10px] pt-[18px] pb-[8px] opacity-50">
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium uppercase leading-[18px] tracking-[0.8px]" style={{ color: FAINT }}>
                  {n.tenGd}
                </span>
                <span className="grid w-[38px] place-items-center">
                  <Icon name="lock" size={15} color={FAINT} />
                </span>
              </div>
            </div>
          );
        }

        const dauIdx = ngay.findIndex((x) => x.gd === n.gd);
        const tre = 200 + Math.min((i - dauIdx) * 26, 26 * 12);
        const gap = gapTay[n.gd] ?? n.gd !== gdHienTai;

        return (
          <Fragment key={n.id}>
            {dauGd ? (
              <div {...len(tre)}>
                <button
                  type="button"
                  onClick={() => setGapTay((c) => ({ ...c, [n.gd]: !gap }))}
                  aria-expanded={!gap}
                  className="flex w-full items-center justify-between px-[10px] pt-[18px] pb-[8px] text-left active:opacity-60"
                >
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium uppercase leading-[18px] tracking-[0.8px]" style={{ color: FAINT }}>
                    {n.tenGd}
                  </span>
                  <span className="grid w-[38px] place-items-center transition-transform duration-200" style={{ transform: gap ? "rotate(-90deg)" : undefined }}>
                    <Icon name="chevron-down" size={18} color={FAINT} strokeWidth={2.2} />
                  </span>
                </button>
              </div>
            ) : null}
            {!gap ? (
              <div {...len(tre)}>
                <NutNgay
                  n={n}
                  laCuoi={cuoiGd}
                  laHomNay={n.soNgay === moc}
                  khongGioiHan={du.laReview || n.daMuaMo}
                  choMua={n.choMua}
                  onBam={() => xinMo(n)}
                />
              </div>
            ) : null}
            {cuoiGd && g ? (
              <div {...len(tre + 20)} className={`${s.len} mt-[14px] mb-[6px]`}>
                <ChanGiaiDoan moKhaoSat={g.moKhaoSat} coKhaoSat={g.coKhaoSat} daKhaoSat={g.daKhaoSat} ngayCuoi={g.ngayCuoi} gap={gap} />
              </div>
            ) : null}
          </Fragment>
        );
      })}

      {du.theKhuyenMai ? (
        <div {...len(220)} className={`${s.len} mt-[14px]`}>
          <TheGioiThieu km={du.theKhuyenMai} onLink={setLink} />
        </div>
      ) : null}

      {cho ? <ThangDau soNgay={cho.soNgay} dangGui={dangGui} onHuy={() => setCho(null)} onXong={(d) => void ghiDau(d)} /> : null}
      {link ? <HopLienKetNgoai url={link} onDong={() => setLink(null)} /> : null}
    </>
  );
}

/** Thẻ giới thiệu sản phẩm thật (cross-sell) của PhaseUnlockPromo. */
function TheGioiThieu({ km, onLink }: { km: KhuyenMai; onLink: (u: string) => void }) {
  return (
    <div className="overflow-hidden rounded-[20px] border-[1.5px] p-[12px]" style={{ background: "rgba(20,40,56,0.38)", borderColor: "#3AA0F0" }}>
      <div className="flex items-start justify-between gap-[6px]">
        <span className="line-clamp-2 shrink text-[16px] font-semibold leading-[23px] text-white">{km.tieuDe}</span>
        {km.nhan ? (
          <span className="rounded-[6px] px-[7px] py-[2px] text-[12px] font-bold leading-[17px] text-white" style={{ background: "#3AA0F0" }}>
            {km.nhan}
          </span>
        ) : null}
      </div>
      {km.moTa ? (
        <p className="mt-[4px] line-clamp-3 text-[12px] font-medium leading-[17px]" style={{ color: MUTED }}>
          {km.moTa}
        </p>
      ) : null}
      <div className="mt-[10px] flex flex-col gap-[6px]">
        {km.link ? (
          <button
            type="button"
            onClick={() => onLink(km.link)}
            className="flex items-center justify-center gap-[5px] rounded-[8px] py-[9px] text-[12px] font-semibold text-white"
            style={{ background: "#3AA0F0" }}
          >
            Tìm hiểu thêm
            <Icon name="chevron-right" size={13} color="#fff" />
          </button>
        ) : null}
        {km.video ? (
          <a
            href={km.video}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-[5px] rounded-[8px] border py-[9px] text-[12px] font-semibold"
            style={{ borderColor: HAIR, color: "#3AA0F0" }}
          >
            <Icon name="play" size={12} color="#3AA0F0" />
            Xem video giới thiệu
          </a>
        ) : null}
      </div>
    </div>
  );
}
