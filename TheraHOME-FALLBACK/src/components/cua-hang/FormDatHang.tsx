"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { MAU, dinhDangGia, giaMon, type MonHang, type ThiTruong } from "./gia";
import s from "./cua-hang.module.css";

/** Sheet đặt hàng = OrderFormModal (TheraHOME-APP/src/components/store/OrderFormModal.tsx).
 *
 * KHÁC APP, có chủ ý: app gửi đơn qua edge function `place-app-order` (Supabase),
 * mà web không bao giờ gọi Supabase. Nên form giữ nguyên, chỉ nút cuối đổi:
 *  - món catalog có external_link → mở trang mua của món đó (tab mới);
 *  - món chiến dịch (giá Quà Tết chỉ máy chủ app tính được) hoặc không có link →
 *    nút "Đặt trong app" và lời nhắn đặt hàng làm trong app.
 * Thông tin khách gõ vào KHÔNG đi đâu cả (không gắn vào link, không lưu).
 * Voucher giới thiệu bạn bè (rpc my_referral) không có trong bản chép D1 nên không hiện.
 * (09/12/2026) */
export function FormDatHang({ mon, thiTruong, tenBanDau, soDienThoaiBanDau, dong }: {
  mon: MonHang;
  thiTruong: ThiTruong;
  tenBanDau: string;
  soDienThoaiBanDau: string;
  dong: () => void;
}) {
  // Sheet được mount lại theo từng món (key = mon.id) nên form tự về mặc định như app.
  const [ten, setTen] = useState(tenBanDau);
  const [sdt, setSdt] = useState(soDienThoaiBanDau);
  const [diaChi, setDiaChi] = useState("");
  const [ghiChu, setGhiChu] = useState("");
  const [soLuong, setSoLuong] = useState(1);
  const [nhan, setNhan] = useState<string | null>(null);

  const gia = giaMon(mon);
  const giaSauGiam = gia ? dinhDangGia(gia.sauGiam, thiTruong) : mon.giaChu;
  const tong = gia ? dinhDangGia(Math.max(0, gia.sauGiam * soLuong), thiTruong) : mon.giaChu;
  const phanTram = gia?.phanTram ?? mon.giamPhanTram;

  const link = !mon.chienDichId && mon.linkMua && /^https?:\/\//i.test(mon.linkMua) ? mon.linkMua : null;
  let tenMien = "";
  try {
    if (link) tenMien = new URL(link).hostname.replace(/^www\./, "");
  } catch {}

  const o = "w-full min-h-[48px] rounded-[15px] border px-[14px] py-[12px] text-[15px] leading-[21px] outline-none";
  const oStyle: React.CSSProperties = { borderColor: MAU.gHairlineNav, background: MAU.gSurfaceNavActive, color: MAU.gText };
  const nhanO = "mb-[7px] flex items-center justify-between";
  const chuNhan = "text-[13px] font-semibold leading-[18px]";

  return (
    <div className={`fixed inset-0 z-50 flex flex-col justify-end ${s.man}`} role="dialog" aria-modal="true" aria-label="Thông tin đặt hàng">
      <button type="button" aria-label="Đóng" onClick={dong} className="absolute inset-0" style={{ background: MAU.overlayScrim }} />
      <div
        className={`relative mx-auto flex w-full max-w-[600px] flex-col overflow-hidden rounded-t-[28px] border ${s.sheet}`}
        style={{
          maxHeight: "92svh",
          paddingBottom: "max(env(safe-area-inset-bottom), 18px)",
          background: MAU.gSurfaceNav,
          borderColor: MAU.gHairlineNav,
          boxShadow: "0 -8px 24px rgba(0,0,0,0.42)",
        }}
      >
        <div className="mx-auto mt-[10px] h-[4px] w-[42px] rounded-[2px]" style={{ background: MAU.gHairlineNav }} />
        <div className="flex items-center px-[20px] py-[14px]">
          <div className="flex-1 pr-[12px]">
            <h2 className="text-[23px] font-bold leading-[29px] tracking-[-0.35px]" style={{ color: MAU.gText }}>Thông tin đặt hàng</h2>
            <p className="mt-[3px] text-[14px] leading-[20px]" style={{ color: MAU.gMuted }}>
              {gia?.nhanChienDich ? `Giá ${gia.nhanChienDich} đã được áp dụng tự động.` : `Ưu đãi ${phanTram}% đã được áp dụng tự động.`}
            </p>
          </div>
          <button type="button" aria-label="Đóng" onClick={dong} className={`flex h-[38px] w-[38px] items-center justify-center rounded-full ${s.bam}`} style={{ background: MAU.gSurfaceNavActive }}>
            <Icon name="x" size={20} color={MAU.gSoft} />
          </button>
        </div>

        <div className="min-h-0 shrink overflow-y-auto px-[20px] pb-[8px]">
          <div className="mb-[18px] flex items-center rounded-[18px] p-[12px]" style={{ background: MAU.gSurfaceNavActive }}>
            <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[14px]" style={{ background: MAU.gSurfaceAction }}>
              <Icon name="shopping-bag" size={21} color={MAU.gAccent} />
            </div>
            <div className="min-w-0 flex-1 px-[11px]">
              <p className="line-clamp-2 text-[15px] font-bold leading-[20px]" style={{ color: MAU.gText }}>{mon.ten}</p>
              <div className="mt-[3px] flex items-center gap-[8px]">
                <span className="text-[12px] line-through" style={{ color: MAU.gFaint }}>{mon.giaChu}</span>
                <span className="text-[15px] font-bold" style={{ color: MAU.gAccent }}>{giaSauGiam}</span>
              </div>
            </div>
            {/* Tag chiến dịch cho món Quà Tết, phần trăm thành viên cho món catalog. */}
            {gia?.nhanChienDich ? (
              <span className="flex items-center gap-[4px] rounded-full px-[8px] py-[5px]" style={{ background: MAU.campaignRed }}>
                <Icon name="gift" size={12} color="#FFFFFF" strokeWidth={2.4} />
                <span className="truncate text-[12px] font-extrabold" style={{ color: "#FFFFFF" }}>{gia.nhanChienDich}</span>
              </span>
            ) : (
              <span className="rounded-full px-[8px] py-[5px] text-[12px] font-extrabold" style={{ background: MAU.successTint, color: MAU.success }}>-{phanTram}%</span>
            )}
          </div>

          <label className="mb-[14px] block">
            <span className={nhanO}><span className={chuNhan} style={{ color: MAU.gSoft }}>Họ và tên</span></span>
            <input value={ten} onChange={(e) => setTen(e.target.value)} autoComplete="name" placeholder="Họ và tên" className={`${o} ${s.input}`} style={oStyle} />
          </label>
          <label className="mb-[14px] block">
            <span className={nhanO}><span className={chuNhan} style={{ color: MAU.gSoft }}>Số điện thoại</span></span>
            <input value={sdt} onChange={(e) => setSdt(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="Số điện thoại" className={`${o} ${s.input}`} style={oStyle} />
          </label>
          <label className="mb-[14px] block">
            <span className={nhanO}><span className={chuNhan} style={{ color: MAU.gSoft }}>Địa chỉ nhận hàng</span></span>
            <textarea value={diaChi} onChange={(e) => setDiaChi(e.target.value)} maxLength={500} autoComplete="street-address" placeholder="Địa chỉ nhận hàng" className={`${o} ${s.input} min-h-[74px] resize-none`} style={oStyle} />
          </label>
          <label className="mb-[14px] block">
            <span className={nhanO}>
              <span className={chuNhan} style={{ color: MAU.gSoft }}>Ghi chú</span>
              <span className="text-[12px] leading-[17px]" style={{ color: MAU.gFaint }}>Không bắt buộc</span>
            </span>
            <textarea value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} maxLength={500} placeholder="Ghi chú" className={`${o} ${s.input} min-h-[74px] resize-none`} style={oStyle} />
          </label>

          <div className="mb-[18px] mt-[1px] flex items-center justify-between">
            <span className={chuNhan} style={{ color: MAU.gSoft }}>Số lượng</span>
            <div className="flex items-center overflow-hidden rounded-[14px]" style={{ background: MAU.gSurfaceNavActive }}>
              <button type="button" aria-label="Giảm số lượng" disabled={soLuong <= 1} onClick={() => setSoLuong((v) => Math.max(1, v - 1))} className="flex h-[40px] w-[42px] items-center justify-center disabled:opacity-[0.48]">
                <Icon name="minus" size={18} color={MAU.gSoft} />
              </button>
              <span className="min-w-[32px] text-center text-[16px] font-bold tabular-nums" style={{ color: MAU.gText }}>{soLuong}</span>
              <button type="button" aria-label="Tăng số lượng" disabled={soLuong >= 10} onClick={() => setSoLuong((v) => Math.min(10, v + 1))} className="flex h-[40px] w-[42px] items-center justify-center disabled:opacity-[0.48]">
                <Icon name="plus" size={18} color={MAU.gSoft} />
              </button>
            </div>
          </div>

          <div className="pt-[17px]" style={{ borderTop: `0.5px solid ${MAU.gHairline}` }}>
            <p className="mb-[10px] text-[16px] font-bold leading-[22px]" style={{ color: MAU.gText }}>Tóm tắt đơn hàng</p>
            <div className="mt-[7px] flex items-center justify-between text-[14px] leading-[20px]">
              <span style={{ color: MAU.gMuted }}>Giá niêm yết</span>
              <span className="font-semibold" style={{ color: MAU.gSoft }}>{mon.giaChu}</span>
            </div>
            <div className="mt-[7px] flex items-center justify-between text-[14px] leading-[20px]" style={{ color: MAU.success }}>
              <span>{gia?.nhanChienDich ? gia.nhanChienDich : "Ưu đãi trong app"}</span>
              <span className="font-semibold">{gia?.nhanChienDich ? giaSauGiam : `-${phanTram}%`}</span>
            </div>
            <div className="mt-[13px] flex items-center justify-between">
              <span className="text-[16px] font-bold leading-[22px]" style={{ color: MAU.gText }}>Tổng cộng</span>
              <span className="text-[22px] font-extrabold leading-[27px] tabular-nums" style={{ color: MAU.gAccent }}>{tong}</span>
            </div>
          </div>

          {nhan ? <p className="mt-[13px] text-center text-[13px] leading-[18px]" style={{ color: MAU.gSoft }}>{nhan}</p> : null}

          {link ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className={`mt-[18px] flex min-h-[52px] items-center justify-center gap-[9px] rounded-[17px] px-[18px] ${s.bam}`}
              style={{ background: MAU.gTick }}
            >
              <Icon name="external-link" size={19} color={MAU.gText} />
              <span className="text-[16px] font-bold leading-[22px]" style={{ color: MAU.gText }}>Đặt hàng tại {tenMien || "website"}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setNhan("Mở app TheraHOME, vào tab Cửa hàng để gửi đơn này.")}
              className={`mt-[18px] flex min-h-[52px] w-full items-center justify-center gap-[9px] rounded-[17px] px-[18px] ${s.bam}`}
              style={{ background: MAU.gTick }}
            >
              <Icon name="smartphone" size={19} color={MAU.gText} />
              <span className="text-[16px] font-bold leading-[22px]" style={{ color: MAU.gText }}>Đặt trong app</span>
            </button>
          )}
          <div className="mt-[11px] flex items-center justify-center gap-[6px]">
            <Icon name="smartphone" size={15} color={MAU.gFaint} />
            <span className="shrink text-center text-[11px] leading-[16px]" style={{ color: MAU.gFaint }}>
              Gửi đơn kèm ưu đãi trong app hiện chỉ làm được trên app TheraHOME.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
