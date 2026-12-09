"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { MAU } from "./chung";

/* Hộp thoại dùng chung của Cộng đồng/Hồ sơ/Thông báo.
 * XacNhan  = Alert.alert hai nút của app (Huỷ + nút đỏ "destructive").
 * TamBaoCao = sheet "Báo cáo bài viết" (reportSheet trong community/index.tsx).
 * Toast    = viên đục tối chữ trắng, 2 giây (styles.toast). (09/12/2026) */

const khongDangKy = () => () => {};

function Cong({ children }: { children: React.ReactNode }) {
  // true chỉ ở trình duyệt (sau hydrate) — portal cần document.body.
  const san = useSyncExternalStore(khongDangKy, () => true, () => false);
  return san ? createPortal(children, document.body) : null;
}

export function XacNhan({
  tieuDe,
  noiDung,
  nut,
  dongY,
  dong,
}: {
  tieuDe: string;
  noiDung?: string;
  nut: string;
  dongY: () => void;
  dong: () => void;
}) {
  return (
    <Cong>
      <div className="fixed inset-0 z-[80] grid place-items-center p-8" style={{ background: "rgba(8,6,16,0.6)" }} onClick={dong}>
        <div
          role="alertdialog"
          aria-label={tieuDe}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[290px] overflow-hidden rounded-[18px] border text-center"
          style={{ background: MAU.menu, borderColor: MAU.vien }}
        >
          <div className="px-5 pt-5 pb-4">
            <div className="text-[17px] font-semibold">{tieuDe}</div>
            {noiDung ? <div className="mt-1 text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>{noiDung}</div> : null}
          </div>
          <div className="flex border-t" style={{ borderColor: MAU.vien }}>
            <button type="button" onClick={dong} className="flex-1 py-3 text-[16px]" style={{ color: MAU.chu }}>
              Huỷ
            </button>
            <button
              type="button"
              onClick={() => {
                dong();
                dongY();
              }}
              className="flex-1 border-l py-3 text-[16px] font-semibold"
              style={{ color: MAU.do, borderColor: MAU.vien }}
            >
              {nut}
            </button>
          </div>
        </div>
      </div>
    </Cong>
  );
}

/** Thông báo một nút (Alert.alert chỉ có OK). */
export function BaoTin({ tieuDe, noiDung, dong }: { tieuDe: string; noiDung?: string; dong: () => void }) {
  return (
    <Cong>
      <div className="fixed inset-0 z-[80] grid place-items-center p-8" style={{ background: "rgba(8,6,16,0.6)" }} onClick={dong}>
        <div role="alertdialog" onClick={(e) => e.stopPropagation()} className="w-full max-w-[290px] overflow-hidden rounded-[18px] border text-center" style={{ background: MAU.menu, borderColor: MAU.vien }}>
          <div className="px-5 pt-5 pb-4">
            <div className="text-[17px] font-semibold">{tieuDe}</div>
            {noiDung ? <div className="mt-1 text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>{noiDung}</div> : null}
          </div>
          <button type="button" onClick={dong} className="w-full border-t py-3 text-[16px] font-semibold" style={{ borderColor: MAU.vien, color: MAU.tim }}>
            OK
          </button>
        </div>
      </div>
    </Cong>
  );
}

export const LY_DO_BAO_CAO = [
  { khoa: "spam", nhan: "Spam" },
  { khoa: "inappropriate", nhan: "Nội dung không phù hợp" },
  { khoa: "harassment", nhan: "Quấy rối" },
  { khoa: "other", nhan: "Khác" },
];

export function TamBaoCao({ tieuDe, phu, chon, dong }: { tieuDe: string; phu?: string; chon: (lyDo: string) => void; dong: () => void }) {
  return (
    <Cong>
      <div
        className="fixed inset-0 z-[80] flex items-end justify-center px-4"
        style={{ background: "rgba(20,24,34,0.45)", paddingBottom: "calc(28px + env(safe-area-inset-bottom))" }}
        onClick={dong}
      >
        <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[34rem] rounded-[20px] border p-[18px]" style={{ background: MAU.menu, borderColor: MAU.vien }}>
          <div className="mb-1 text-[16px] leading-[23px] font-semibold">{tieuDe}</div>
          {phu ? <div className="mb-[14px] text-[14px] leading-[19px]" style={{ color: MAU.chuMo }}>{phu}</div> : null}
          {LY_DO_BAO_CAO.map((l) => (
            <button key={l.khoa} type="button" onClick={() => chon(l.khoa)} className="block w-full border-t py-[13px] text-left text-[16px] leading-[23px]" style={{ borderColor: MAU.vien }}>
              {l.nhan}
            </button>
          ))}
          <button type="button" onClick={dong} className="mt-1 w-full py-[13px] text-[16px] font-semibold" style={{ color: MAU.chuNhat }}>
            Huỷ
          </button>
        </div>
      </div>
    </Cong>
  );
}

/** Toast 2 giây. `day` = khoảng cách tới đáy màn hình. */
export function useToast() {
  const [chu, setChu] = useState<string | null>(null);
  const hen = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (hen.current) clearTimeout(hen.current); }, []);
  const hien = useCallback((s: string) => {
    setChu(s);
    if (hen.current) clearTimeout(hen.current);
    hen.current = setTimeout(() => setChu(null), 2000);
  }, []);
  return { chu, hien };
}

export function Toast({ chu, day = "calc(var(--nav-cao) + 14px)" }: { chu: string | null; day?: string }) {
  if (!chu) return null;
  return (
    <div role="status" className="fixed inset-x-5 z-[75] mx-auto max-w-[32rem] rounded-[14px] px-4 py-3 text-center text-[14px] leading-[19px]" style={{ bottom: day, background: MAU.menu }}>
      {chu}
    </div>
  );
}
