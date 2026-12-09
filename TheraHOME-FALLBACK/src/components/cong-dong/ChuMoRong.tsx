"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { MAU } from "./chung";

/** = ExpandableText: kẹp 3 dòng, "Xem thêm"/"Thu gọn" màu xám (không tím —
 * chủ app dặn 2026-10-26). Đo bằng scrollHeight sau khi vẽ thay cho lượt đo
 * ẩn của RN; bấm chữ không mở bài. (09/12/2026) */
export function ChuMoRong({ text, dong = 3, className, style }: { text: string; dong?: number; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const [mo, setMo] = useState(false);
  const [dai, setDai] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !mo) setDai(el.scrollHeight > el.clientHeight + 1);
  }, [text, mo]);
  if (!text) return null;
  return (
    <div>
      <div
        ref={ref}
        className={`whitespace-pre-line break-words ${className ?? ""}`}
        style={{ ...style, ...(mo ? {} : { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: dong, overflow: "hidden" }) }}
      >
        {text}
      </div>
      {dai || mo ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMo((v) => !v);
          }}
          className={`mt-[2px] font-semibold ${className ?? ""}`}
          style={{ ...style, color: MAU.chuMo }}
        >
          {mo ? "Thu gọn" : "Xem thêm"}
        </button>
      ) : null}
    </div>
  );
}
