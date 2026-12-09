"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import s from "./lo-trinh.module.css";

/* Viên chọn máy ở góc phải tiêu đề. Dịch từ
 * TheraHOME-APP/src/components/ProductDropdown.tsx (appearance="glass").
 * Chỉ một máy thì là nhãn trơn, không mũi tên, không menu. Chọn máy ghi
 * cookie `san_pham` (Trang chủ đọc cùng cookie đó) thay cho selectedProductId
 * của app, rồi mở ?sp= để trang dựng lại ngay. (09/12/2026) */

function ghiMay(id: string) {
  document.cookie = `san_pham=${encodeURIComponent(id)}; path=/; max-age=${400 * 86_400}; samesite=lax`;
}

export function ChonMay({ dsMay, mayId }: { dsMay: { id: string; ten: string }[]; mayId: string }) {
  const router = useRouter();
  const [mo, setMo] = useState(false);
  const goc = useRef<HTMLDivElement>(null);
  const may = dsMay.find((m) => m.id === mayId);
  const mot = dsMay.length <= 1;

  useEffect(() => {
    if (!mo) return;
    const dong = (e: PointerEvent) => {
      if (!goc.current?.contains(e.target as Node)) setMo(false);
    };
    document.addEventListener("pointerdown", dong);
    return () => document.removeEventListener("pointerdown", dong);
  }, [mo]);

  // App ghim máy đầu tiên tìm được làm lựa chọn, để lần sau mở lại vẫn đúng
  // lộ trình đó: chưa có cookie thì ghi máy đang xem.
  useEffect(() => {
    if (may && !document.cookie.split("; ").some((c) => c.startsWith("san_pham="))) ghiMay(may.id);
  }, [may]);

  if (!may) return null;
  return (
    <div ref={goc} className="relative min-w-0 shrink">
      <button
        type="button"
        disabled={mot}
        onClick={() => setMo((v) => !v)}
        aria-expanded={mot ? undefined : mo}
        className="flex min-w-0 max-w-full items-center gap-[8px] rounded-full border px-[14px] py-[9px]"
        style={{ background: "rgba(255,255,255,0.06)", borderColor: "rgba(255,255,255,0.12)" }}
      >
        <span className="size-[8px] shrink-0 rounded-full" style={{ background: "#5FB8F5" }} />
        <span className="min-w-0 shrink truncate text-[15px] font-semibold leading-[20px] tracking-[-0.2px] text-white">{may.ten}</span>
        {mot ? null : (
          <span className="transition-transform duration-200" style={{ transform: mo ? "rotate(180deg)" : undefined }}>
            <Icon name="chevron-down" size={15} color="rgba(255,255,255,0.65)" />
          </span>
        )}
      </button>
      {mo ? (
        <div
          className={`${s.mo} absolute right-0 top-[calc(100%+10px)] z-40 min-w-[190px] overflow-hidden rounded-[16px] border`}
          style={{ background: "rgba(10,20,30,0.78)", borderColor: "rgba(255,255,255,0.12)", backdropFilter: "blur(12px)" }}
          role="menu"
        >
          {dsMay.map((m) => (
            <button
              key={m.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setMo(false);
                if (m.id === mayId) return;
                ghiMay(m.id);
                router.push(`/lo-trinh?sp=${encodeURIComponent(m.id)}`);
              }}
              className="flex w-full items-center gap-[10px] px-[14px] py-[12px] text-left"
              style={{ background: m.id === mayId ? "rgba(255,255,255,0.06)" : "transparent" }}
            >
              <span className="size-[8px] shrink-0 rounded-full" style={{ background: "#5FB8F5" }} />
              <span className="flex-1 text-[16px] leading-[23px] text-white">{m.ten}</span>
              {m.id === mayId ? <Icon name="check" size={16} color="#5FB8F5" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
