"use client";

import s from "@/components/lo-trinh/lo-trinh.module.css";
import { Icon } from "@/components/Icon";

/* "Rời khỏi TheraHOME?" trước khi mở link ngoài.
 * Dịch từ TheraHOME-APP/src/components/ExternalLinkModal.tsx; "Tiếp tục" mở
 * tab mới thay cho trình duyệt trong app. (09/12/2026) */
function tenMien(url: string) {
  return url.replace(/^https?:\/\//, "").split("/")[0];
}

export function HopLienKetNgoai({ url, onDong }: { url: string; onDong: () => void }) {
  return (
    <div
      className={`${s.mo} fixed inset-0 z-50 flex items-center justify-center p-[24px]`}
      style={{ background: "rgba(8,10,16,0.62)" }}
      onClick={onDong}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex w-full max-w-[340px] flex-col items-center rounded-[20px] border p-[20px]"
        style={{ background: "#1C1A26", borderColor: "rgba(255,255,255,0.12)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-[12px] grid size-[44px] place-items-center rounded-full" style={{ background: "rgba(255,255,255,0.06)" }}>
          <Icon name="external-link" size={20} color="rgba(255,255,255,0.65)" />
        </div>
        <h2 className="text-center text-[18px] font-semibold leading-[24px] text-white">Rời khỏi TheraHOME?</h2>
        <p className="mt-[6px] text-center text-[14px] leading-[19px]" style={{ color: "rgba(255,255,255,0.65)" }}>
          Bạn sẽ được chuyển đến {tenMien(url)} trong trình duyệt để tiếp tục.
        </p>
        <div className="mt-[18px] flex w-full gap-[8px]">
          <button
            type="button"
            onClick={onDong}
            className="flex-1 rounded-[14px] py-[11px] text-[16px] font-semibold text-white active:opacity-70"
            style={{ background: "rgba(255,255,255,0.06)" }}
          >
            Huỷ
          </button>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onDong}
            className="flex-1 rounded-[14px] py-[11px] text-center text-[16px] font-semibold text-white active:opacity-70"
            style={{ background: "#5FB8F5" }}
          >
            Tiếp tục
          </a>
        </div>
      </div>
    </div>
  );
}
