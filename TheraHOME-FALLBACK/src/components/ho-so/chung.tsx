"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { BaoTin } from "@/components/cong-dong/HopThoai";
import { CO_TRONG_APP } from "@/components/cong-dong/chung";

/* Mảnh dùng chung cho các màn Hồ sơ (tone "glass" của app: nền sky[4],
 * thẻ surface viền hairline, icon màu tick). (09/12/2026) */

export const KINH = {
  nen: "#060D14", // homeGlassColors.sky[4] — ScreenContainer tone glass
  mat: "rgba(20,40,56,0.38)",
  noi: "rgba(255,255,255,0.06)",
  vien: "rgba(255,255,255,0.12)",
  chuMo: "rgba(255,255,255,0.65)",
  chuNhat: "rgba(255,255,255,0.55)",
  xanh: "#2F8FFF", // tick
  do: "#FF5A5F", // dotMissed
};

/** Khung một màn Hồ sơ: nền tối, cột 34rem, chừa chỗ thanh tab. */
export function KhungHoSo({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)]" style={{ background: KINH.nen }}>
      <div className="mx-auto max-w-[34rem]" style={{ paddingBottom: "calc(var(--nav-cao) + 40px)" }}>
        {children}
      </div>
    </div>
  );
}

/** Một hàng trong thẻ menu. `href` = đi tới màn web; `trongApp` = tính năng
 * chỉ có trên điện thoại, bấm vào thì báo "Có trong app". */
export function HangMenu({
  icon,
  nhan,
  phu,
  href,
  trongApp,
  cuoi,
  mauIcon = KINH.chuMo,
  coMuiTen = true,
}: {
  icon: string;
  nhan: string;
  phu?: React.ReactNode;
  href?: string;
  trongApp?: string;
  cuoi?: boolean;
  mauIcon?: string;
  coMuiTen?: boolean;
}) {
  const [bao, setBao] = useState(false);
  const lop = `flex w-full items-center gap-3 px-4 py-[14px] text-left active:bg-[rgba(255,255,255,0.06)] ${cuoi ? "" : "border-b"}`;
  const noiDung = (
    <>
      <Icon name={icon} size={20} color={mauIcon} />
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] leading-[23px] font-semibold">{nhan}</span>
        {phu ? <span className="mt-0.5 block text-[14px] leading-[19px]" style={{ color: KINH.chuMo }}>{phu}</span> : null}
      </span>
      {coMuiTen ? <Icon name="chevron-right" size={16} color={KINH.chuNhat} /> : null}
    </>
  );
  if (href) {
    const ngoai = /^(https?:|mailto:|tel:)/.test(href);
    return ngoai ? (
      <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={lop} style={{ borderColor: KINH.vien }}>
        {noiDung}
      </a>
    ) : (
      <Link href={href} className={lop} style={{ borderColor: KINH.vien }}>
        {noiDung}
      </Link>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setBao(true)} className={lop} style={{ borderColor: KINH.vien }}>
        {noiDung}
      </button>
      {bao ? <BaoTin tieuDe={trongApp ?? nhan} noiDung={CO_TRONG_APP} dong={() => setBao(false)} /> : null}
    </>
  );
}

/** Thẻ kính bo 20 viền hairline (styles.card + radius.lg). */
export function The({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`overflow-hidden rounded-[20px] border ${className ?? ""}`} style={{ background: KINH.mat, borderColor: KINH.vien, ...style }}>
      {children}
    </div>
  );
}

/** Nhãn mục viết hoa màu tick (theme.type.captionSm + uppercase). */
export function NhanMuc({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`mb-2 text-[12px] leading-[17px] font-medium tracking-[0.4px] uppercase ${className ?? ""}`} style={{ color: KINH.xanh }}>
      {children}
    </p>
  );
}

/** Công tắc 44×26 của các màn Cài đặt (toggleTrack/toggleThumb). */
export function CongTacNho({ bat, doi, nhan }: { bat: boolean; doi: (v: boolean) => void; nhan: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={bat}
      aria-label={nhan}
      onClick={() => doi(!bat)}
      className="relative h-[26px] w-11 shrink-0 rounded-[13px] transition-colors"
      style={{ background: bat ? KINH.xanh : KINH.vien }}
    >
      <span className="absolute top-[3px] size-5 rounded-full bg-white transition-[left]" style={{ left: bat ? 21 : 3 }} />
    </button>
  );
}

/** Một nút bất kỳ mà bấm vào chỉ báo "Có trong app" (ví dụ Xoá tài khoản —
 * việc không hoàn tác được, app bắt xác minh lại trước khi xoá). */
export function NutTrongApp({ tieuDe, className, style, children }: { tieuDe: string; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const [bao, setBao] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setBao(true)} className={className} style={style}>
        {children}
      </button>
      {bao ? <BaoTin tieuDe={tieuDe} noiDung={CO_TRONG_APP} dong={() => setBao(false)} /> : null}
    </>
  );
}
