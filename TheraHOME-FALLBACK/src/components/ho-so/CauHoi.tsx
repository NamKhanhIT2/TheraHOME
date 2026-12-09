"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { KINH } from "./chung";

/** FaqItem của app/profile/help.tsx: bấm câu hỏi để mở/đóng câu trả lời. */
export function CauHoi({ q, a }: { q: string; a: string }) {
  const [mo, setMo] = useState(false);
  return (
    <div className="border-b last:border-b-0" style={{ borderColor: KINH.vien }}>
      <button type="button" aria-expanded={mo} onClick={() => setMo((v) => !v)} className="flex w-full items-center gap-[10px] px-4 py-[14px] text-left">
        <span className="flex-1 text-[16px] leading-[23px] font-semibold">{q}</span>
        <Icon name={mo ? "chevron-down" : "chevron-right"} size={16} color={KINH.chuNhat} />
      </button>
      {mo ? <p className="px-4 pb-[14px] text-[16px] leading-[23px]" style={{ color: KINH.chuMo }}>{a}</p> : null}
    </div>
  );
}
