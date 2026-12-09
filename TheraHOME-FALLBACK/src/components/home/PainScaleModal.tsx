"use client";

import { useRef, useState } from "react";
import { G, painColor } from "./mau";

/* Cổng chấm mức khó chịu 0–10 trước khi mở ngày. Dịch từ
 * TheraHOME-APP/src/components/PainScaleModal.tsx + MoodFace.tsx. Home của app
 * tự mở nó khi bấm "Bắt đầu hôm nay" (useRequestDay): ngày đã có điểm thì
 * vào thẳng, chưa có thì hỏi trước. (09/12/2026) */

const MAT = ["🥳", "😄", "😊", "🙂", "😐", "😕", "😟", "😣", "😖", "😫", "😭"];

function nhanMuc(v: number) {
  if (v === 0) return "Không khó chịu";
  if (v <= 3) return "Khó chịu nhẹ";
  if (v <= 7) return "Khó chịu vừa";
  return "Khó chịu nhiều";
}

function ThanhTruot({ value, onChange, color }: { value: number; onChange: (v: number) => void; color: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pct, setPct] = useState(value / 10);
  const theo = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    setPct(p);
    const v = Math.round(p * 10);
    if (v !== value) onChange(v);
  };
  const dat = (v: number) => {
    const k = Math.max(0, Math.min(10, v));
    setPct(k / 10);
    onChange(k);
  };
  return (
    <div>
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuenow={value}
        aria-label="Mức độ khó chịu"
        className="relative flex h-[44px] cursor-pointer touch-none items-center"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          theo(e.clientX);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && theo(e.clientX)}
        onPointerUp={() => setPct(value / 10)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") dat(value + 1);
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") dat(value - 1);
        }}
      >
        <div className="h-[7px] w-full rounded-[4px]" style={{ background: G.hairline }} />
        <div className="absolute left-0 top-[18.5px] h-[6px] rounded-[3px]" style={{ width: `${pct * 100}%`, background: color }} />
        <div
          className="absolute top-[12px] -ml-[10px] size-[20px] rounded-full border-[3px] border-white"
          style={{ left: `${pct * 100}%`, background: color }}
        />
      </div>
      <div className="mt-[4px] flex justify-between text-[12px] font-medium leading-[17px]" style={{ color: G.textFaint }}>
        <span>0 · Không khó chịu</span>
        <span>10 · Rất khó chịu</span>
      </div>
    </div>
  );
}

export function PainScaleModal({
  ngay,
  dangGui,
  onHuy,
  onXong,
}: {
  ngay: number;
  dangGui: boolean;
  onHuy: () => void;
  onXong: (v: number) => void;
}) {
  const [v, setV] = useState(3);
  const mau = painColor(v);
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-[24px]"
      style={{ background: "rgba(8,10,16,0.62)" }}
      onClick={dangGui ? undefined : onHuy}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[34rem] rounded-[20px] border p-[20px]"
        style={{ background: G.menu, borderColor: G.hairline }}
      >
        <h2 className="text-[18px] font-semibold leading-[24px] text-white">Ngày {ngay} · Mức độ khó chịu hôm nay</h2>
        <p className="mb-[18px] mt-[4px] text-[14px] leading-[19px]" style={{ color: G.textMuted }}>
          Vuốt sang phải nếu bạn đang khó chịu nhiều hơn
        </p>
        <div className="flex flex-col items-center gap-[4px]">
          <div
            role="img"
            aria-label={`${v} / 10`}
            className="grid size-[92px] place-items-center rounded-full"
            style={{ background: `${mau}20` }}
          >
            <span key={v} className="text-[66px] leading-[81px] motion-safe:animate-[nay_0.35s_cubic-bezier(0.34,1.56,0.64,1)]">
              {MAT[v]}
            </span>
          </div>
          <p className="mt-[6px] text-[22px] font-bold leading-[28px]" style={{ color: mau }}>
            {v}
          </p>
          <p className="text-[16px] font-semibold leading-[23px] text-white">{nhanMuc(v)}</p>
        </div>
        <div className="mt-[20px]">
          <ThanhTruot value={v} onChange={setV} color={mau} />
        </div>
        <button
          type="button"
          disabled={dangGui}
          onClick={() => onXong(v)}
          className="mt-[18px] w-full rounded-[14px] px-[20px] py-[15px] text-[16px] font-semibold leading-[20px] text-white transition-opacity active:opacity-85 disabled:opacity-45"
          style={{ background: "#007FD9" }}
        >
          {dangGui ? "…" : "Tiếp tục"}
        </button>
      </div>
      <style>{`@keyframes nay{0%{transform:scale(.72)}100%{transform:scale(1)}}`}</style>
    </div>
  );
}
