"use client";

import { useState } from "react";
import s from "@/components/lo-trinh/lo-trinh.module.css";

/* Cổng "Mức độ khó chịu hôm nay" trước khi mở một ngày chưa có điểm.
 * Dịch từ TheraHOME-APP/src/components/PainScaleModal.tsx + MoodFace.tsx:
 * mặc định 3, thang 0–10, mặt cảm xúc + số + nhãn, nút "Tiếp tục".
 * Thanh trượt PanResponder của app ở đây là <input type=range>. (09/12/2026) */

// painScaleSteps trong src/theme/colors.ts
const MAU = ["#17287D", "#1F36A9", "#2845D6", "#3153FF", "#4632B2", "#5B2FBB", "#742BB6", "#91259F", "#B22472", "#D12661", "#EF2A5C"];
const MAT = ["🥳", "😄", "😊", "🙂", "😐", "😕", "😟", "😣", "😖", "😫", "😭"];

function nhan(v: number) {
  if (v === 0) return "Không khó chịu";
  if (v <= 3) return "Khó chịu nhẹ";
  if (v <= 7) return "Khó chịu vừa";
  return "Khó chịu nhiều";
}

export function ThangDau({
  soNgay,
  dangGui,
  onHuy,
  onXong,
}: {
  soNgay: number;
  dangGui: boolean;
  onHuy: () => void;
  onXong: (diem: number) => void;
}) {
  const [diem, setDiem] = useState(3);
  const mau = MAU[diem];
  return (
    <div
      className={`${s.mo} fixed inset-0 z-50 flex items-center justify-center p-[24px]`}
      style={{ background: "rgba(8,10,16,0.62)" }}
      onClick={dangGui ? undefined : onHuy}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-[420px] rounded-[20px] border p-[20px]"
        style={{ background: "#1C1A26", borderColor: "rgba(255,255,255,0.12)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-[18px] font-semibold leading-[24px] text-white">Ngày {soNgay} · Mức độ khó chịu hôm nay</h2>
        <p className="mt-[4px] mb-[18px] text-[14px] leading-[19px]" style={{ color: "rgba(255,255,255,0.65)" }}>
          Vuốt sang phải nếu bạn đang khó chịu nhiều hơn
        </p>
        <div className="flex flex-col items-center gap-[4px]">
          <div
            role="img"
            aria-label={`${diem} / 10`}
            className="grid size-[92px] place-items-center rounded-full"
            style={{ background: `${mau}20` }}
          >
            <span key={diem} className={`${s.nay} select-none text-[66px] leading-[81px]`}>
              {MAT[diem]}
            </span>
          </div>
          <div className="mt-[6px] text-[22px] font-bold leading-[28px]" style={{ color: mau }}>
            {diem}
          </div>
          <div className="text-[16px] font-semibold leading-[23px] text-white">{nhan(diem)}</div>
        </div>
        <div className="mt-[20px]">
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={diem}
            onChange={(e) => setDiem(Number(e.target.value))}
            aria-label="Mức độ khó chịu"
            className={s.truot}
            style={{ ["--mau" as string]: mau, ["--phan" as string]: `${diem * 10}%` }}
          />
          <div className="mt-[4px] flex justify-between text-[12px] font-medium leading-[17px]" style={{ color: "rgba(255,255,255,0.55)" }}>
            <span>0 · Không khó chịu</span>
            <span>10 · Rất khó chịu</span>
          </div>
        </div>
        <button
          type="button"
          disabled={dangGui}
          onClick={() => onXong(diem)}
          className="mt-[18px] flex w-full items-center justify-center rounded-[14px] px-[20px] py-[15px] text-[16px] font-semibold leading-[20px] text-white transition-opacity active:opacity-85 disabled:opacity-45"
          style={{ background: "#007FD9" }}
        >
          {dangGui ? <span className="size-[18px] animate-spin rounded-full border-2 border-white/40 border-t-white" /> : "Tiếp tục"}
        </button>
      </div>
    </div>
  );
}
